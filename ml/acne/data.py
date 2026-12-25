"""ACNE04 / Acne04-v2 dataset for AcneNet (CenterNet targets at stride 4)."""
from __future__ import annotations

import json
import math
import os
import random
from pathlib import Path

import cv2
import numpy as np
import torch
from torch.utils.data import Dataset

from acne.model import STRIDE

# ACNE_DATA=data_bd switches training and evaluation to the Bangladeshi set (relative to ml/)
DATA = Path(__file__).resolve().parents[1] / os.environ.get("ACNE_DATA", "data/acne")


def load_records(split: str) -> list[dict]:
    d = json.loads((DATA / "annotations.json").read_text())
    return [r for r in d["images"] if r["split"] == split]


def build_targets(lesions: np.ndarray, out_h: int, out_w: int):
    """lesions: [N,3] (x, y, r) in input pixels. Returns heat[1,H,W], reg[3,H,W] (log r, dx, dy), mask[H,W]."""
    heat = np.zeros((1, out_h, out_w), np.float32)
    reg = np.zeros((3, out_h, out_w), np.float32)
    mask = np.zeros((out_h, out_w), np.float32)
    ys, xs = np.mgrid[0:out_h, 0:out_w]
    for x, y, r in lesions[np.argsort(lesions[:, 2])] if len(lesions) else []:   # big last, so it wins shared cells
        cx, cy, ro = x / STRIDE, y / STRIDE, max(r / STRIDE, 0.5)
        ix, iy = int(cx), int(cy)
        if not (0 <= ix < out_w and 0 <= iy < out_h):
            continue
        sigma = max(0.8, 0.5 * ro)
        x0, x1 = max(0, ix - int(3 * sigma) - 1), min(out_w, ix + int(3 * sigma) + 2)
        y0, y1 = max(0, iy - int(3 * sigma) - 1), min(out_h, iy + int(3 * sigma) + 2)
        g = np.exp(-((xs[y0:y1, x0:x1] - ix) ** 2 + (ys[y0:y1, x0:x1] - iy) ** 2) / (2 * sigma**2))
        heat[0, y0:y1, x0:x1] = np.maximum(heat[0, y0:y1, x0:x1], g)
        reg[:, iy, ix] = (math.log(ro), cx - ix, cy - iy)
        mask[iy, ix] = 1.0
    return heat, reg, mask


def color_jitter(img: np.ndarray, rng: random.Random) -> np.ndarray:
    x = img.astype(np.float32)
    x = x * rng.uniform(0.75, 1.25) + rng.uniform(-18, 18)                 # contrast / brightness
    gray = x.mean(axis=2, keepdims=True)
    x = gray + (x - gray) * rng.uniform(0.75, 1.25)                         # saturation
    x = x * np.array([rng.uniform(0.94, 1.06) for _ in range(3)], np.float32)  # per-channel gain (white balance)
    return np.clip(x, 0, 255).astype(np.uint8)


class AcneDataset(Dataset):
    def __init__(self, split: str, train: bool, crop: int = 768, images: Path | None = None):
        self.records = load_records(split)
        self.train, self.crop = train, crop
        self.images = images or DATA / "images"
        self.rng = random.Random(0)

    def __len__(self):
        return len(self.records)

    def __getitem__(self, i: int):
        rec = self.records[i]
        img = cv2.cvtColor(cv2.imread(str(self.images / rec["file"])), cv2.COLOR_BGR2RGB)
        les = np.array(rec["lesions"], np.float32).reshape(-1, 3)
        if self.train:
            rng = random.Random(self.rng.random() + i)
            s = rng.uniform(0.7, 1.3)
            img = cv2.resize(img, None, fx=s, fy=s, interpolation=cv2.INTER_LINEAR)
            les = les * s
            if rng.random() < 0.5:
                img = img[:, ::-1].copy()
                les[:, 0] = img.shape[1] - 1 - les[:, 0]
            img = color_jitter(img, rng)
            c = self.crop
            pad_h, pad_w = max(0, c - img.shape[0]), max(0, c - img.shape[1])
            if pad_h or pad_w:
                img = cv2.copyMakeBorder(img, 0, pad_h, 0, pad_w, cv2.BORDER_CONSTANT, value=(124, 116, 104))
            x0 = rng.randint(0, img.shape[1] - c); y0 = rng.randint(0, img.shape[0] - c)
            img = img[y0:y0 + c, x0:x0 + c]
            les = les - np.array([x0, y0, 0], np.float32)
            keep = (les[:, 0] >= 0) & (les[:, 0] < c) & (les[:, 1] >= 0) & (les[:, 1] < c)
            les = les[keep]
        else:   # pad to a multiple of 32 so the stride-32 stage lines up
            h, w = img.shape[:2]
            img = cv2.copyMakeBorder(img, 0, (-h) % 32, 0, (-w) % 32, cv2.BORDER_CONSTANT, value=(124, 116, 104))
        t = torch.from_numpy(img).permute(2, 0, 1).contiguous()
        heat, reg, mask = build_targets(les, img.shape[0] // STRIDE, img.shape[1] // STRIDE)
        return t, torch.from_numpy(heat), torch.from_numpy(reg), torch.from_numpy(mask), i
