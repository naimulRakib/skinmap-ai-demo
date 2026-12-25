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


def eye_white(gray: np.ndarray, pts: np.ndarray) -> float:
    """90th percentile of the two eye boxes: how much light there is, whatever the skin tone."""
    v = []
    for eye in ([33, 133, 159, 145], [263, 362, 386, 374]):
        x0, y0 = np.floor(pts[eye].min(0)).astype(int).clip(0)
        x1, y1 = np.floor(pts[eye].max(0)).astype(int) + 1
        v.append(gray[y0:y1, x0:x1].ravel())
    v = np.concatenate(v)
    return float(np.percentile(v, 90)) if v.size else 0.0


def assess(blur: float, brightness: float, yaw: float, pitch: float, eyes: float = 0.0) -> tuple[bool, list[str]]:
    reasons: list[str] = []
    if blur < QUALITY["minBlurScore"]:
        reasons.append("blurry")
    # a dark face is not a dark room: judge the light by the eyes, so the darkest skin is not turned away
    lit = eyes >= QUALITY["minEyeWhite"] and brightness >= QUALITY["minBrightnessAny"]
    if brightness < QUALITY["minBrightness"] and not lit:
        reasons.append("too_dark")
    if brightness > QUALITY["maxBrightness"]:
        reasons.append("too_bright")
    if abs(yaw) > QUALITY["maxYawDeg"] or abs(pitch) > QUALITY["maxPitchDeg"]:
        reasons.append("off_angle")
    return (not reasons), reasons
