"""Acne / wrinkle integration. Pure-logic tests run anywhere; tests that need the real ONNX files skip when absent."""
import hashlib
import json
from pathlib import Path
from types import SimpleNamespace

import cv2
import numpy as np
import pytest
from jsonschema import Draft202012Validator

from vision_service import acne, framing, masks, pipeline, wrinkle
from vision_service.config import SCHEMA_DIR
from vision_service.models import LoadedModel, Models

FIX = Path(__file__).parent / "fixtures"
LM = json.loads((FIX / "portrait_landmarks.json").read_text())["points"]
IMG = cv2.imread(str(FIX / "portrait.jpg"))
H, W = IMG.shape[:2]
PTS = np.array(LM, np.float32) * [W, H]
FACE_W = float(np.linalg.norm(PTS[454] - PTS[234]))
SCHEMA = Draft202012Validator(json.loads((SCHEMA_DIR / "vision-result.schema.json").read_text()))
HAVE = {n: (Models().dir / f"{n}.onnx").exists() for n in ("acne", "wrinkle")}


class FakeSession:
    """An 'ONNX session' that returns a crafted output, to test everything around the network."""
    def __init__(self, fn):
        self.fn = fn
        self.last_input = None

    def run(self, _names, feeds):
        (x,) = feeds.values()
        self.last_input = x
        return self.fn(x)


def fake_acne(peaks, thr=0.3):
    """peaks: [(x, y, r)] in the network's input pixels."""
    def fn(x):
        h, w = x.shape[2] // 4, x.shape[3] // 4
        heat = np.full((1, 1, h, w), -8.0, np.float32)
        logr = np.zeros((1, 1, h, w), np.float32)
        off = np.zeros((1, 2, h, w), np.float32)
        for px, py, r in peaks:
            ix, iy = int(px // 4), int(py // 4)
            heat[0, 0, iy, ix] = 3.0
            logr[0, 0, iy, ix] = np.log(r / 4)
            off[0, :, iy, ix] = (px / 4 - ix, py / 4 - iy)
        return [heat, logr, off]
    return LoadedModel(FakeSession(fn), {"version": "fake", "threshold": thr, "faceWidth": 486.0})


# ── framing ─────────────────────────────────────────────────────────────────
def test_face_window_is_clipped_and_bounds_the_work():
    x0, y0, x1, y1 = framing.face_window((H, W), PTS, FACE_W)
    assert 0 <= x0 < x1 <= W and 0 <= y0 < y1 <= H
    assert (x1 - x0) * (y1 - y0) < 0.6 * W * H       # the face window is a fraction of the photo
    big = np.array([[5000.0, 5000.0]] * 478, np.float32)
    assert framing.face_window((H, W), big, 100.0)[2:] == (W, H)   # never leaves the image


# ── acne ────────────────────────────────────────────────────────────────────
def test_acne_decode_extracts_peaks_with_subcell_offsets():
    heat = np.full((16, 16), -8.0, np.float32); heat[5, 7] = 2.0
    logr = np.zeros((16, 16), np.float32); logr[5, 7] = np.log(3.0)
    off = np.zeros((2, 16, 16), np.float32); off[:, 5, 7] = (0.25, 0.5)
    cx, cy, r, s = acne.decode(heat, logr, off, thr=0.3)
    assert len(cx) == 1 and abs(cx[0] - 29.0) < 1e-4 and abs(cy[0] - 22.0) < 1e-4 and abs(r[0] - 12.0) < 1e-4 and s[0] > 0.85


def test_acne_detect_maps_back_to_original_image_coordinates():
    """A lesion placed at a known spot of the (cropped, scaled) network input must come back at the right original pixel."""
    skin = np.ones((H, W), np.uint8)
    x0, y0, x1, y1 = framing.face_window((H, W), PTS, FACE_W)
    s = 486.0 / FACE_W
    # pick an original-image point inside the window, find where it lands in the network input
    ox, oy = PTS[1]                                   # nose tip
    net_x, net_y = (ox - x0) * s, (oy - y0) * s
    model = fake_acne([(net_x, net_y, 8.0)])
    cx, cy, r, sc = acne.detect(model, IMG, FACE_W, skin, PTS)
    assert len(cx) == 1
    assert abs(cx[0] - ox) < 4.5 / s and abs(cy[0] - oy) < 4.5 / s     # within one network cell
    assert abs(r[0] - 8.0 / s) < 0.5
    inp = model.session.last_input
    assert inp.shape[2] % 32 == 0 and inp.shape[3] % 32 == 0 and inp.dtype == np.float32   # padded for the stride-32 stage


def test_acne_scale_uses_pose_invariant_face_height_when_the_model_declares_it():
    seen = {}
    def fn(x):
        seen["shape"] = x.shape
        h, w = x.shape[2] // 4, x.shape[3] // 4
        return [np.full((1, 1, h, w), -8.0, np.float32), np.zeros((1, 1, h, w), np.float32), np.zeros((1, 2, h, w), np.float32)]
    face_h = float(np.linalg.norm(PTS[152] - PTS[10]))
    x0, y0, x1, y1 = framing.face_window((H, W), PTS, FACE_W)
    acne.detect(LoadedModel(FakeSession(fn), {"faceHeight": 745.4, "faceWidth": 486.0, "threshold": 0.3}), IMG, FACE_W, np.ones((H, W), np.uint8), PTS)
    s = 745.4 / face_h
    assert abs(seen["shape"][3] - (x1 - x0) * s) <= 32 and abs(seen["shape"][2] - (y1 - y0) * s) <= 32   # scaled by height, then padded


def test_acne_detections_outside_skin_are_dropped():
    skin = np.zeros((H, W), np.uint8)                 # nothing is skin
    s = 486.0 / FACE_W
    x0, y0, *_ = framing.face_window((H, W), PTS, FACE_W)
    model = fake_acne([((PTS[1][0] - x0) * s, (PTS[1][1] - y0) * s, 8.0)])
    assert len(acne.detect(model, IMG, FACE_W, skin, PTS)[0]) == 0


def test_pipeline_assigns_lesions_to_regions_and_matches_the_contract():
    s = 486.0 / FACE_W
    x0, y0, *_ = framing.face_window((H, W), PTS, FACE_W)
    cheek = PTS[[116, 117, 118, 119, 100, 142, 49, 203, 206, 216, 207, 187, 147, 123]].mean(0)   # centre of the right-cheek polygon
    model = fake_acne([((cheek[0] - x0) * s, (cheek[1] - y0) * s, 8.0)])
    store = Models(Path("/nonexistent"))
    store._cache["acne"] = model
    r = pipeline.analyze(IMG, LM, store)
    assert [e.message for e in SCHEMA.iter_errors(r)] == []
    by = {g["name"]: g for g in r["regions"]}
    assert len(by["rightCheek"]["acneLesions"]) == 1 and all(len(by[n]["acneLesions"]) == 0 for n in by if n != "rightCheek")
    lesion = by["rightCheek"]["acneLesions"][0]
    assert lesion["cls"] == "other" and 0 < lesion["conf"] <= 1 and all(0 <= v <= 1 for v in lesion["bbox"])
    assert r["models"] == {"acne": {"version": "fake", "experimental": False}}
    assert "wrinkleDensity" not in by["rightCheek"]
    assert r["faceAcne"]["count"] == 1 and len(r["faceAcne"]["lesions"]) == 1


def test_face_acne_counts_lesions_outside_the_display_regions():
    s = 486.0 / FACE_W
    x0, y0, *_ = framing.face_window((H, W), PTS, FACE_W)
    jaw = (PTS[172] * 0.7 + PTS[1] * 0.3)                # lower cheek / jaw: skin, but in none of the 5 regions
    model = fake_acne([((jaw[0] - x0) * s, (jaw[1] - y0) * s, 8.0)])
    store = Models(Path("/nonexistent")); store._cache["acne"] = model
    r = pipeline.analyze(IMG, LM, store)
    assert sum(len(g["acneLesions"]) for g in r["regions"]) == 0
    assert r["faceAcne"]["count"] == 1


def test_a_failing_model_never_breaks_the_analysis():
    def boom(_x):
        raise RuntimeError("model exploded")
    store = Models(Path("/nonexistent"))
    store._cache["acne"] = LoadedModel(FakeSession(boom), {"version": "broken"})
    r = pipeline.analyze(IMG, LM, store)
    assert "models" not in r and all("acneLesions" not in g for g in r["regions"])
    assert len(r["regions"]) == 5


# ── wrinkle ─────────────────────────────────────────────────────────────────
def test_texture_map_is_identical_to_the_one_used_for_evaluation_in_ml():
    # the same hash is asserted in ml/wrinkle/test_texture.py against ml's implementation
    img = np.random.RandomState(0).randint(0, 256, (64, 48, 3), dtype=np.uint8)
    assert hashlib.sha1(wrinkle.texture_map(img).tobytes()).hexdigest() == "bb10979e8a873dfc0c23d0d46bcf6c37aef847c2"


def test_texture_map_highlights_dark_creases_and_is_near_zero_on_flat_regions():
    flat = np.full((64, 64, 3), 150, np.uint8)
    assert wrinkle.texture_map(flat).max() <= 2      # the +1 in the formula's denominator leaves ~255/(1+150) = 1.7
    line = flat.copy(); line[30:33, :] = 60
    t = wrinkle.texture_map(line)
    assert t[31, 32] > 100 and t[5, 32] <= 2


def test_wrinkle_input_is_four_channel_masked_and_normalised():
    skin = np.zeros((64, 64), np.uint8); skin[16:48, 16:48] = 1
    img = np.full((64, 64, 3), 200, np.uint8); img[30:33, :] = 80
    x = wrinkle.model_input(img, skin)
    assert x.shape == (1, 4, 64, 64) and x.dtype == np.float32
    assert x[0, :, 0, 0].tolist() == [-1.0] * 4          # outside the skin mask -> black in all channels
    assert 1.0 >= x.max() and x.min() >= -1.0 and x[0, 3, 31, 32] > -0.8   # the crease shows up in the texture channel


def test_wrinkle_density_is_a_fraction_per_region_and_flagged_experimental():
    def fn(x):   # call the whole row y == middle a wrinkle
        out = np.full((1, 1, x.shape[2], x.shape[3]), -5.0, np.float32)
        out[0, 0, x.shape[2] // 2, :] = 5.0
        return [out]
    store = Models(Path("/nonexistent"))
    store._cache["wrinkle"] = LoadedModel(FakeSession(fn), {"version": "fake-w", "faceWidth": 400.0})
    r = pipeline.analyze(IMG, LM, store)
    assert [e.message for e in SCHEMA.iter_errors(r)] == []
    dens = {g["name"]: g["wrinkleDensity"] for g in r["regions"]}
    assert all(0.0 <= v <= 1.0 for v in dens.values()) and any(v > 0 for v in dens.values())
    assert r["models"] == {"wrinkle": {"version": "fake-w", "experimental": True}}


def test_skin_mask_excludes_eyes_brows_and_lips():
    m = masks.skin_mask(PTS, (H, W))
    at = lambda i: m[int(round(PTS[i][1])), int(round(PTS[i][0]))]       # same rounding as fillPoly
    assert at(4) == 1                                                    # nose tip is skin
    assert at(159) == 0 and at(386) == 0                                 # both eyes
    assert at(13) == 0                                                   # mouth
    assert at(105) == 0 and at(334) == 0                                 # both eyebrows


# ── with the real exported models (skipped when they are not installed) ─────
@pytest.mark.skipif(not HAVE["wrinkle"], reason="models/wrinkle.onnx not installed")
def test_real_wrinkle_model_finds_creases_on_the_portrait():
    r = pipeline.analyze(IMG, LM, Models())
    assert [e.message for e in SCHEMA.iter_errors(r)] == []
    assert r["models"]["wrinkle"]["experimental"] is True
    dens = {g["name"]: g["wrinkleDensity"] for g in r["regions"]}
    assert dens["leftCheek"] > 0.01 or dens["rightCheek"] > 0.01          # visible nasolabial folds / under-eye lines


@pytest.mark.skipif(not HAVE["acne"], reason="models/acne.onnx not installed")
def test_real_acne_model_returns_a_contract_valid_result():
    r = pipeline.analyze(IMG, LM, Models())
    assert [e.message for e in SCHEMA.iter_errors(r)] == []
    assert r["models"]["acne"]["experimental"] is False
    assert all(isinstance(g["acneLesions"], list) for g in r["regions"])
