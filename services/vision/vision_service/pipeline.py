from __future__ import annotations

import time

import cv2
import numpy as np

import logging

from . import acne, features, masks, quality, wrinkle
from .config import N_LANDMARKS, NORM_FACE_W
from .models import Models

log = logging.getLogger("vision")


class AnalysisError(ValueError):
    pass


def decode_image(data: bytes) -> np.ndarray:
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise AnalysisError("could not decode image")
    return img


def analyze(img: np.ndarray, landmarks: list[list[float]], models: Models | None = None) -> dict:
    """img: BGR uint8. landmarks: 478 [x, y] normalised to this image (MediaPipe convention)."""
    if len(landmarks) != N_LANDMARKS:
        raise AnalysisError(f"expected {N_LANDMARKS} landmarks, got {len(landmarks)}")
    h, w = img.shape[:2]
    pts = np.array(landmarks, np.float32)[:, :2] * np.array([w, h], np.float32)
    orig_img, orig_pts = img, pts.copy()   # the learned models run at the original resolution

    # scale-normalise so every pixel statistic is resolution independent
    face_w = float(np.linalg.norm(pts[quality.EDGE_R] - pts[quality.EDGE_L]))
    if face_w < 40:
        raise AnalysisError("face too small in image")
    s = NORM_FACE_W / face_w
    img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
    pts = pts * s
    h, w = img.shape[:2]

    lab = features.to_lab(img)
    masks = features.region_masks(pts, (h, w))
    union = np.zeros((h, w), bool)
    for m in masks.values():
        union |= m.astype(bool)

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    x0, y0 = np.floor(pts.min(0)).astype(int).clip(0)
    x1, y1 = np.ceil(pts.max(0)).astype(int)
    blur = quality.laplacian_variance(gray[y0:y1, x0:x1])
    brightness = float(gray[union].mean())
    yaw, pitch = quality.estimate_pose(pts)
    ok, reasons = quality.assess(blur, brightness, yaw, pitch, quality.eye_white(gray, pts))

    ita, fitz, monk = features.skin_tone(lab, masks)
    regions = [features.region_metrics(n, lab, m, ok) for n, m in masks.items()]

    result = dict(
        v=1,
        ts=int(time.time() * 1000),
        quality=dict(blur=round(blur, 1), brightness=round(brightness, 1), yaw=round(yaw, 1), pitch=round(pitch, 1), ok=ok, reasons=reasons),
        ita=round(ita, 1),
        toneGroup=dict(fitzpatrick=fitz, monk=monk),
        regions=regions,
        mode="live",
    )
    if models is not None:
        _add_learned_models(result, orig_img, orig_pts, face_w, models)
    return result


def _add_learned_models(result: dict, img: np.ndarray, pts: np.ndarray, face_w: float, models: Models) -> None:
    """Adds acneLesions / wrinkleDensity per region when the corresponding ONNX model is available. Never raises."""
    h, w = img.shape[:2]
    info: dict = {}
    regions = {r["name"]: r for r in result["regions"]}

    acne_model = models.acne()
    if acne_model is not None:
        try:
            skin = masks.skin_mask(pts, (h, w))
            cx, cy, r, sc = acne.detect(acne_model, img, face_w, skin, pts)
            region_px = features.region_masks(pts, (h, w))
            for name, reg in regions.items():
                m = region_px[name]
                inside = [i for i in range(len(cx)) if m[min(h - 1, max(0, int(round(cy[i])))), min(w - 1, max(0, int(round(cx[i]))))] > 0]
                reg["acneLesions"] = [
                    dict(bbox=[round(float(max(0.0, cx[i] - r[i]) / w), 4), round(float(max(0.0, cy[i] - r[i]) / h), 4),
                               round(float(min(w, 2 * r[i]) / w), 4), round(float(min(h, 2 * r[i]) / h), 4)],
                         cls="other", conf=round(float(sc[i]), 3))      # ACNE04 has no lesion-type labels
                    for i in inside
                ]
            def lesion(i: int) -> dict:
                return dict(bbox=[round(float(max(0.0, cx[i] - r[i]) / w), 4), round(float(max(0.0, cy[i] - r[i]) / h), 4),
                                  round(float(min(w, 2 * r[i]) / w), 4), round(float(min(h, 2 * r[i]) / h), 4)],
                            cls="other", conf=round(float(sc[i]), 3))
            # every lesion on facial skin: the display regions hold only about a third of them
            result["faceAcne"] = dict(count=int(len(cx)), lesions=[lesion(i) for i in range(len(cx))])
            info["acne"] = dict(version=acne_model.version, experimental=False)
        except Exception:  # noqa: BLE001
            log.exception("acne model failed; reporting classical features only")

    wr_model = models.wrinkle()
    if wr_model is not None:
        try:
            wmask, s, origin = wrinkle.segment(wr_model, img, face_w, pts, masks.skin_mask)
            region_px = features.region_masks((pts - np.array(origin, np.float32)) * s, wmask.shape)
            for name, reg in regions.items():
                m = region_px[name].astype(bool)
                reg["wrinkleDensity"] = round(float((wmask & m).sum() / max(1, m.sum())), 4)
            info["wrinkle"] = dict(version=wr_model.version, experimental=True)
        except Exception:  # noqa: BLE001
            log.exception("wrinkle model failed; omitting wrinkleDensity")

    if info:
        result["models"] = info
