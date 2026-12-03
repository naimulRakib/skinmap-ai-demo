"""Peak extraction for AcneNet outputs (numpy only). Mirrored in services/vision/vision_service/acne.py (parity-tested)."""
from __future__ import annotations

import cv2
import numpy as np

from acne.model import STRIDE


def sigmoid(x: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-x))


def decode(heat_logit: np.ndarray, logr: np.ndarray, offset: np.ndarray, thr: float = 0.05, top_k: int = 400):
    """heat_logit/logr: [H,W]; offset: [2,H,W]. Returns x, y, r (input pixels) and scores, best first."""
    p = sigmoid(heat_logit).astype(np.float32)
    peak = (p == cv2.dilate(p, np.ones((3, 3), np.uint8))) & (p >= thr)   # 3x3 non-maximum suppression
    ys, xs = np.nonzero(peak)
    scores = p[ys, xs]
    order = np.argsort(-scores)[:top_k]
    ys, xs, scores = ys[order], xs[order], scores[order]
    cx = (xs + offset[0, ys, xs]) * STRIDE
    cy = (ys + offset[1, ys, xs]) * STRIDE
    r = np.exp(np.clip(logr[ys, xs], -3, 4)) * STRIDE
    return cx, cy, r, scores


def to_boxes(cx, cy, r) -> np.ndarray:
    return np.stack([cx - r, cy - r, cx + r, cy + r], axis=1) if len(cx) else np.zeros((0, 4))
