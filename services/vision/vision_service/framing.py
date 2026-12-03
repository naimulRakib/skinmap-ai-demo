"""Crop to a window around the face before running a learned model, so compute does not depend on how the
photo was framed (a full-body shot would otherwise be upscaled to millions of pixels)."""
from __future__ import annotations

import numpy as np

# Both training sets show the face at ~54% of the image width: margin = (1/0.54 - 1) / 2 of the face width on each side.
MARGIN = 0.43


def face_window(shape: tuple[int, int], pts: np.ndarray, face_w: float, margin: float = MARGIN) -> tuple[int, int, int, int]:
    """(x0, y0, x1, y1) in pixels: the landmark bounding box grown by `margin * face_w`, clipped to the image."""
    h, w = shape
    m = margin * face_w
    x0 = int(max(0, np.floor(pts[:, 0].min() - m)))
    y0 = int(max(0, np.floor(pts[:, 1].min() - m)))
    x1 = int(min(w, np.ceil(pts[:, 0].max() + m)))
    y1 = int(min(h, np.ceil(pts[:, 1].max() + m)))
    return x0, y0, x1, y1
