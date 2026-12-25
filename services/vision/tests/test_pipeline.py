import io
import json
from pathlib import Path

import cv2
import numpy as np
import pytest
from fastapi.testclient import TestClient
from jsonschema import Draft202012Validator

from vision_service import app as app_module
from vision_service import features, pipeline
from vision_service.app import app
from vision_service.models import Models
from vision_service.config import REGIONS, SCHEMA_DIR

FIX = Path(__file__).parent / "fixtures"
LM = json.loads((FIX / "portrait_landmarks.json").read_text())["points"]
IMG = cv2.imread(str(FIX / "portrait.jpg"))
SCHEMA = Draft202012Validator(json.loads((SCHEMA_DIR / "vision-result.schema.json").read_text()))


def test_result_matches_contract_schema():
    r = pipeline.analyze(IMG, LM)
    assert [e.message for e in SCHEMA.iter_errors(r)] == []
    assert {g["name"] for g in r["regions"]} == set(REGIONS)
    assert r["mode"] == "live"


def test_acne_and_wrinkle_are_absent_not_faked():
    for g in pipeline.analyze(IMG, LM)["regions"]:
        assert "acneLesions" not in g and "wrinkleDensity" not in g


def test_frontal_sharp_portrait_passes_quality_and_pose_is_near_zero():
    q = pipeline.analyze(IMG, LM)["quality"]
    assert q["ok"], q
    assert abs(q["yaw"]) < 10 and abs(q["pitch"]) < 10


def test_blur_darkness_and_overexposure_are_flagged():
    blurred = pipeline.analyze(cv2.GaussianBlur(IMG, (0, 0), 3), LM)["quality"]
    assert "blurry" in blurred["reasons"] and not blurred["ok"]
    dark = pipeline.analyze((IMG * 0.25).astype(np.uint8), LM)["quality"]
    assert "too_dark" in dark["reasons"]
    bright = pipeline.analyze(np.clip(IMG.astype(np.int32) + 120, 0, 255).astype(np.uint8), LM)["quality"]
    assert "too_bright" in bright["reasons"]


def test_dark_skin_in_good_light_is_not_called_a_dark_room():
    skin = np.zeros(IMG.shape[:2], np.uint8)
    pts = (np.array(LM)[:, :2] * [IMG.shape[1], IMG.shape[0]]).astype(np.int32)
    cv2.fillConvexPoly(skin, cv2.convexHull(pts), 1)
    for eye in (OPEN_EYES := ([33, 133, 159, 145], [263, 362, 386, 374])):
        x0, y0 = pts[eye].min(0); x1, y1 = pts[eye].max(0)
        skin[y0:y1 + 1, x0:x1 + 1] = 0
    dark_skin = np.where(skin[..., None] == 1, IMG * 0.4, IMG).astype(np.uint8)
    for eye in OPEN_EYES:  # whites of the eyes as a camera sees them in daylight
        x0, y0 = pts[eye].min(0); x1, y1 = pts[eye].max(0)
        dark_skin[y0:y1 + 1, x0:x0 + (x1 - x0) // 4] = 190
    q = pipeline.analyze(dark_skin, LM)["quality"]
    assert q["brightness"] < 80 and "too_dark" not in q["reasons"]


def test_symmetric_cheeks_are_similar():
    r = {g["name"]: g for g in pipeline.analyze(IMG, LM)["regions"]}
    assert abs(r["leftCheek"]["rednessIdx"] - r["rightCheek"]["rednessIdx"]) < 3


def test_redness_follows_a_star():
    base = {g["name"]: g for g in pipeline.analyze(IMG, LM)["regions"]}
    lab = cv2.cvtColor(IMG.astype(np.float32) / 255, cv2.COLOR_BGR2Lab)
    lab[..., 1] += 12   # push everything redder
    redder = (np.clip(cv2.cvtColor(lab, cv2.COLOR_Lab2BGR), 0, 1) * 255).astype(np.uint8)
    r = {g["name"]: g for g in pipeline.analyze(redder, LM)["regions"]}
    assert r["rightCheek"]["rednessIdx"] > base["rightCheek"]["rednessIdx"] + 5


def test_shine_detects_painted_highlights():
    h, w = IMG.shape[:2]
    pts = np.array(LM) * [w, h]
    cx, cy = pts[[68, 104, 69, 108, 151]].mean(0).astype(int)   # inside forehead
    shiny = IMG.copy()
    cv2.ellipse(shiny, (int(cx), int(cy + 12)), (22, 10), 0, 0, 360, (250, 250, 250), -1)
    base = next(g for g in pipeline.analyze(IMG, LM)["regions"] if g["name"] == "forehead")
    after = next(g for g in pipeline.analyze(shiny, LM)["regions"] if g["name"] == "forehead")
    assert after["shineIdx"] > base["shineIdx"] + 0.05


@pytest.mark.parametrize("ita,fitz", [(60, 1), (45, 2), (30, 3), (15, 4), (-10, 5), (-45, 6)])
def test_fitzpatrick_bins(ita, fitz):
    assert features.fitzpatrick(ita) == fitz


def test_monk_is_monotonic_and_bounded():
    vals = [features.monk_estimate(i) for i in range(70, -50, -10)]
    assert vals == sorted(vals) and vals[0] >= 1 and vals[-1] <= 10


def test_api_roundtrip_and_errors(tmp_path, monkeypatch):
    monkeypatch.setattr(app_module, "MODELS", Models(tmp_path))   # an empty model folder, whatever is installed locally
    c = TestClient(app)
    assert c.get("/health").json()["models"] == {"acne": False, "wrinkle": False}
    ok, buf = cv2.imencode(".jpg", IMG)
    r = c.post("/analyze", files={"image": ("f.jpg", io.BytesIO(buf.tobytes()), "image/jpeg")}, data={"landmarks": json.dumps(LM)})
    assert r.status_code == 200 and [e.message for e in SCHEMA.iter_errors(r.json())] == []
    bad = c.post("/analyze", files={"image": ("f.jpg", io.BytesIO(buf.tobytes()), "image/jpeg")}, data={"landmarks": "[[0,0]]"})
    assert bad.status_code == 422
    notimg = c.post("/analyze", files={"image": ("f.jpg", io.BytesIO(b"nope"), "image/jpeg")}, data={"landmarks": json.dumps(LM)})
    assert notimg.status_code == 422
