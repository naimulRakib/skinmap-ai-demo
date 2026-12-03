"""Texture map used as the 4th input channel (Moon et al., ICPR 2024, Eq. 1):

    T(x, y) = (1 - I(x, y) / (1 + I_G(sigma)(x, y))) * 255,   Gaussian sigma = 5, kernel 21x21

I is the 8-bit grayscale image (0..255). Dark creases (I below its local mean) give large T; values < 0 are clipped.
"""
from __future__ import annotations

import cv2
import numpy as np

SIGMA = 5
KSIZE = 21


def texture_map(bgr: np.ndarray) -> np.ndarray:
    """BGR uint8 image -> uint8 texture map (same size)."""
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
    blur = cv2.GaussianBlur(gray, (KSIZE, KSIZE), SIGMA)
    t = (1.0 - gray / (1.0 + blur)) * 255.0
    return np.clip(t, 0, 255).astype(np.uint8)


def to_model_input(bgr_masked: np.ndarray, texture_masked: np.ndarray) -> np.ndarray:
    """Masked BGR image + masked texture -> float32 [1, 4, H, W] in [-1, 1]: RGB then texture (authors' inference.py layout)."""
    rgb = cv2.cvtColor(bgr_masked, cv2.COLOR_BGR2RGB).astype(np.float32).transpose(2, 0, 1) / 255.0 * 2.0 - 1.0
    tex = texture_masked.astype(np.float32)[None] / 255.0 * 2.0 - 1.0
    return np.concatenate([rgb, tex], axis=0)[None]
