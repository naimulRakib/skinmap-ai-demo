"""Classical colour/texture features per face region. All statistics run on a scale-normalised face."""
from __future__ import annotations

import math

import cv2
import numpy as np

from .config import NORM_FACE_W, REGIONS

# Chardon et al. 1991 ITA bins -> Fitzpatrick-like groups (lower bound, group), descending
_ITA_BINS = [(55, 1), (41, 2), (28, 3), (10, 4), (-30, 5)]


def region_masks(pts: np.ndarray, shape: tuple[int, int]) -> dict[str, np.ndarray]:
    h, w = shape
    out = {}
    for name, idx in REGIONS.items():
        m = np.zeros((h, w), np.uint8)
        cv2.fillPoly(m, [np.round(pts[idx]).astype(np.int32)], 1)
        out[name] = m
    return out


def to_lab(bgr: np.ndarray) -> np.ndarray:
    """CIELAB, L in 0..100, a/b ~ -127..127 (D65 sRGB)."""
    return cv2.cvtColor(bgr.astype(np.float32) / 255.0, cv2.COLOR_BGR2Lab)


def ita_degrees(L: float, b: float) -> float:
    return math.degrees(math.atan2(L - 50.0, b if abs(b) > 1e-6 else 1e-6))


def fitzpatrick(ita: float) -> int:
    for lo, g in _ITA_BINS:
        if ita > lo:
            return g
    return 6


def monk_estimate(ita: float) -> int:
    """Rough linear map ITA(+65..-40) -> Monk 1..10. An estimate, not a clinical scale."""
    t = (min(max(ita, -40.0), 65.0) + 40.0) / 105.0
    return int(min(10, max(1, round(10 - t * 9))))


def _masked_blur(x: np.ndarray, m: np.ndarray, sigma: float) -> np.ndarray:
    """Gaussian blur that only averages pixels inside m (normalised convolution)."""
    mf = m.astype(np.float32)
    num = cv2.GaussianBlur(x * mf, (0, 0), sigma)
    den = cv2.GaussianBlur(mf, (0, 0), sigma)
    return num / np.maximum(den, 1e-3)


def region_metrics(name: str, lab: np.ndarray, mask: np.ndarray, quality_ok: bool) -> dict:
    inner = cv2.erode(mask, np.ones((5, 5), np.uint8))
    m = inner.astype(bool)
    n = int(m.sum())
    poly_area = max(1, int(mask.sum()))
    coverage = min(1.0, n / (0.6 * poly_area))
    if n < 150:
        return dict(name=name, rednessIdx=0.0, spotCount=0, spotAreaPct=0.0, shineIdx=0.0, textureIdx=0.0, confidence=0.0)

    L, a, b = lab[..., 0], lab[..., 1], lab[..., 2]

    # redness: mean a* (higher = redder)
    redness = float(a[m].mean())

    # spots: darker-than-surroundings blobs
    bg = _masked_blur(L, m, sigma=0.05 * NORM_FACE_W)
    diff = (bg - L) * m
    thr = max(4.0, 2.5 * float(diff[m].std()))
    spots = ((diff > thr) & m).astype(np.uint8)
    cnt, _, stats, _ = cv2.connectedComponentsWithStats(spots, connectivity=8)
    areas = stats[1:, cv2.CC_STAT_AREA]
    areas = areas[(areas >= 6) & (areas <= 600)]

    # shine: bright, desaturated pixels relative to this region's own median (works across skin tones)
    chroma = np.sqrt(a * a + b * b)
    shiny = (L > np.median(L[m]) + 15.0) & (chroma < 0.6 * np.median(chroma[m])) & m
    shine = float(shiny.sum() / n)

    # texture: high-frequency luminance energy
    hp = L - cv2.GaussianBlur(L, (0, 0), 1.5)
    texture = float(np.abs(hp[m]).mean())

    conf = float(np.clip(coverage, 0, 1) * (1.0 if quality_ok else 0.6))
    return dict(
        name=name,
        rednessIdx=round(redness, 2),
        spotCount=int(len(areas)),
        spotAreaPct=round(float(areas.sum()) / n * 100.0, 2),
        shineIdx=round(min(1.0, shine), 3),
        textureIdx=round(texture, 3),
        confidence=round(conf, 2),
    )


def skin_tone(lab: np.ndarray, masks: dict[str, np.ndarray]) -> tuple[float, int, int]:
    union = np.zeros(lab.shape[:2], bool)
    for m in masks.values():
        union |= cv2.erode(m, np.ones((5, 5), np.uint8)).astype(bool)
    L, b = lab[..., 0], lab[..., 2]
    sel = union & (L < np.median(L[union]) + 15.0)  # drop specular highlights
    ita = ita_degrees(float(np.median(L[sel])), float(np.median(b[sel])))
    return ita, fitzpatrick(ita), monk_estimate(ita)
