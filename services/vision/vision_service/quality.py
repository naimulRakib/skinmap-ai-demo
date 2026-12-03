"""Image-quality + pose. The pose formulas are mirrored in src/core/scan/quality.ts: keep them in sync."""
from __future__ import annotations

import cv2
import numpy as np

from .config import BLUR_W, QUALITY

# landmark indices
EDGE_L, EDGE_R, NOSE_TIP, EYE_L, EYE_R, MOUTH = 234, 454, 1, 33, 263, 13
PITCH_BASELINE = 0.62  # nose-tip position between eye line (0) and mouth (1) for a frontal face (measured on a frontal sample)
PITCH_GAIN = 120.0


def estimate_pose(pts: np.ndarray) -> tuple[float, float]:
    """Approximate (yaw, pitch) in degrees from 2D landmarks. Good enough for a gate, not for measurement."""
    xl, xr, xn = pts[EDGE_L, 0], pts[EDGE_R, 0], pts[NOSE_TIP, 0]
    r = (xn - xl) / max(xr - xl, 1e-6)
    yaw = (r - 0.5) * 180.0
    ye = (pts[EYE_L, 1] + pts[EYE_R, 1]) / 2
    p = (pts[NOSE_TIP, 1] - ye) / max(pts[MOUTH, 1] - ye, 1e-6)
    pitch = (p - PITCH_BASELINE) * PITCH_GAIN
    return float(yaw), float(pitch)


def laplacian_variance(gray_face: np.ndarray) -> float:
    h, w = gray_face.shape
    g = cv2.resize(gray_face, (BLUR_W, max(1, round(h * BLUR_W / w))), interpolation=cv2.INTER_AREA)
    return float(cv2.Laplacian(g, cv2.CV_64F, ksize=3).var())


def assess(blur: float, brightness: float, yaw: float, pitch: float) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    if blur < QUALITY["minBlurScore"]:
        reasons.append("blurry")
    if brightness < QUALITY["minBrightness"]:
        reasons.append("too_dark")
    if brightness > QUALITY["maxBrightness"]:
        reasons.append("too_bright")
    if abs(yaw) > QUALITY["maxYawDeg"] or abs(pitch) > QUALITY["maxPitchDeg"]:
        reasons.append("off_angle")
    return (not reasons), reasons
