"""Pixel masks from landmark index loops."""
from __future__ import annotations

import cv2
import numpy as np

from .config import SKIN


def skin_mask(pts: np.ndarray, shape: tuple[int, int]) -> np.ndarray:
    """uint8 {0,1} mask of facial skin: face oval minus eyes, eyebrows and lips. `pts` are pixel coordinates."""
    h, w = shape
    m = np.zeros((h, w), np.uint8)
    cv2.fillPoly(m, [np.round(pts[SKIN["outline"]]).astype(np.int32)], 1)
    for hole in SKIN["holes"]:
        cv2.fillPoly(m, [np.round(pts[hole]).astype(np.int32)], 0)
    return m
