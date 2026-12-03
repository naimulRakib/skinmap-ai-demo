"""Acne lesion detection with the AcneNet ONNX model (trained in ml/acne on ACNE04 + Acne04-v2 labels).

The peak decoding mirrors ml/acne/decode.py (parity-tested). Faces are scaled so the landmark face width is
ACNE_FACE_W pixels: the same 54% of the 896-px training width that both ACNE04 and FFHQ show.
"""
from __future__ import annotations

import cv2
import numpy as np

from .framing import face_window

STRIDE = 4
FACE_W = 486.0                      # 0.542 * 896: median face width / image width in ACNE04, at the training width
# Face HEIGHT (landmark 10 forehead -> 152 chin) does not shrink when the head turns; width does. ACNE04 is shot
# from the side, so its widths are foreshortened: scaling a frontal selfie by width would shrink it ~23% below
# the training scale. Models that declare faceHeight are scaled by height (0.832 * 896 = 745 px in ACNE04).
MEAN = np.array([0.485, 0.456, 0.406], np.float32) * 255.0
STD = np.array([0.229, 0.224, 0.225], np.float32) * 255.0


def decode(heat_logit: np.ndarray, logr: np.ndarray, offset: np.ndarray, thr: float, top_k: int = 400):
    p = (1.0 / (1.0 + np.exp(-heat_logit))).astype(np.float32)
    peak = (p == cv2.dilate(p, np.ones((3, 3), np.uint8))) & (p >= thr)   # 3x3 non-maximum suppression
    ys, xs = np.nonzero(peak)
    scores = p[ys, xs]
    order = np.argsort(-scores)[:top_k]
    ys, xs, scores = ys[order], xs[order], scores[order]
    cx = (xs + offset[0, ys, xs]) * STRIDE
    cy = (ys + offset[1, ys, xs]) * STRIDE
    r = np.exp(np.clip(logr[ys, xs], -3, 4)) * STRIDE
    return cx, cy, r, scores


def detect(model, img_bgr: np.ndarray, face_width_px: float, skin: np.ndarray, pts: np.ndarray, threshold: float | None = None):
    """Returns lesions as (cx, cy, r, score) arrays in the ORIGINAL image's pixels, restricted to skin."""
    thr = threshold if threshold is not None else float(model.meta.get("threshold", 0.3))
    if "faceHeight" in model.meta:
        s = float(model.meta["faceHeight"]) / max(1.0, float(np.linalg.norm(pts[152] - pts[10])))
    else:
        s = float(model.meta.get("faceWidth", FACE_W)) / face_width_px
    x0, y0, x1, y1 = face_window(img_bgr.shape[:2], pts, face_width_px)
    img = cv2.resize(img_bgr[y0:y1, x0:x1], None, fx=s, fy=s, interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR)
    h, w = img.shape[:2]
    img = cv2.copyMakeBorder(img, 0, (-h) % 32, 0, (-w) % 32, cv2.BORDER_CONSTANT, value=(104, 116, 124))   # BGR of the training pad colour
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB).astype(np.float32)
    x = ((rgb - MEAN) / STD).transpose(2, 0, 1)[None].astype(np.float32)
    heat, size, off = model.session.run(None, {"image": x})
    cx, cy, r, sc = decode(heat[0, 0], size[0, 0], off[0], thr)
    cx, cy, r = cx / s + x0, cy / s + y0, r / s              # back to the original image
    if len(cx):
        ih, iw = skin.shape
        xi = np.clip(np.round(cx).astype(int), 0, iw - 1)
        yi = np.clip(np.round(cy).astype(int), 0, ih - 1)
        keep = skin[yi, xi] > 0                              # drop hair / background / lip detections
        cx, cy, r, sc = cx[keep], cy[keep], r[keep], sc[keep]
    return cx, cy, r, sc
