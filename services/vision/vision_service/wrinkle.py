"""EXPERIMENTAL facial wrinkle segmentation with the released FFHQ-Wrinkle U-Net (Moon et al., ICPR 2024).

Input is 4-channel: skin-masked RGB plus the texture map T = (1 - I / (1 + G_sigma(I))) * 255 (sigma 5, 21x21),
both scaled to [-1, 1]. Faces are scaled so the landmark face width is FACE_W px (54% of 1024, as in FFHQ).
Not validated: see ml/README.md (could not reproduce the published scores). Never used for decisions.
"""
from __future__ import annotations

import cv2
import numpy as np

from .framing import face_window

FACE_W = 557.0   # 0.544 * 1024
SIGMA, KSIZE = 5, 21


def texture_map(bgr: np.ndarray) -> np.ndarray:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY).astype(np.float32)
    blur = cv2.GaussianBlur(gray, (KSIZE, KSIZE), SIGMA)
    return np.clip((1.0 - gray / (1.0 + blur)) * 255.0, 0, 255).astype(np.uint8)


def model_input(bgr: np.ndarray, skin: np.ndarray) -> np.ndarray:
    """[1,4,H,W] float32: masked RGB then masked texture, in [-1, 1]."""
    tex = texture_map(bgr)
    m = skin.astype(bool)
    img = bgr.copy(); img[~m] = 0
    tex[~m] = 0
    rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB).astype(np.float32).transpose(2, 0, 1) / 255.0 * 2.0 - 1.0
    return np.concatenate([rgb, tex.astype(np.float32)[None] / 255.0 * 2.0 - 1.0], axis=0)[None]


def segment(model, img_bgr: np.ndarray, face_width_px: float, pts: np.ndarray, skin_fn):
    """Returns (boolean wrinkle mask, scale, (x0, y0)): the mask lives in the cropped+scaled frame, so a landmark
    maps into it as (pt - origin) * scale. `skin_fn(pts_in_frame, shape)` -> skin mask."""
    s = float(model.meta.get("faceWidth", FACE_W)) / face_width_px
    x0, y0, x1, y1 = face_window(img_bgr.shape[:2], pts, face_width_px)
    img = cv2.resize(img_bgr[y0:y1, x0:x1], None, fx=s, fy=s, interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LINEAR)
    h, w = img.shape[:2]
    skin = skin_fn((pts - np.array([x0, y0], np.float32)) * s, (h, w))
    ph, pw = (-h) % 16, (-w) % 16
    x = model_input(img, skin)
    x = np.pad(x, ((0, 0), (0, 0), (0, ph), (0, pw)), constant_values=-1.0)   # -1 == masked/black, like outside the face
    score = model.session.run(None, {"input": x})[0][0, 0, :h, :w]            # logit(wrinkle) - logit(background)
    return (score > 0) & skin.astype(bool), s, (x0, y0)
