"""Evaluate a FFHQ-Wrinkle U-Net checkpoint on the authors' test images.

Reproduces the authors' pipeline: mask everything except BiSeNet skin(1)/nose(10), texture map from the unmasked
image (Eq. 1), 4-channel input, argmax over 2 classes. Reports JSI / F1 / pixel accuracy against the manual masks.
Published reference (U-Net, texture-map pretraining, RGB+Texture, full test set): JSI 0.4831, F1 0.6442, Acc 0.9957.

    python -m wrinkle.eval_ffhq --ckpt path/to/stage2_unet.pth [--size 1024]
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import numpy as np
import torch
from scipy.ndimage import zoom

from common import metrics
from wrinkle.texture import texture_map, to_model_input
from wrinkle.unet import UNet

DATA = Path(__file__).resolve().parents[1] / "data" / "ffhq_test"


def load_unet(ckpt: str, device: torch.device) -> UNet:
    # weights_only=True: the checkpoint comes from a public download, so refuse anything but tensors/containers
    state = torch.load(ckpt, map_location="cpu", weights_only=True)
    state = state.get("model", state)
    state = {k[7:] if k.startswith("module.") else k: v for k, v in state.items()}
    model = UNet(n_channels=4, n_classes=2)
    model.load_state_dict(state)  # strict: every key must match, or the architecture differs from the checkpoint
    return model.to(device).eval()


def authors_mask(parsed512: np.ndarray) -> np.ndarray:
    p = zoom(parsed512, (2, 2), order=0)
    return (p == 1) | (p == 10)


@torch.inference_mode()
def predict(model: UNet, bgr: np.ndarray, face_mask: np.ndarray, size: int, device) -> np.ndarray:
    """Returns a boolean wrinkle mask at the input resolution."""
    h, w = bgr.shape[:2]
    tex = texture_map(bgr)
    img_m = bgr.copy(); img_m[~face_mask] = 0
    tex_m = tex.copy(); tex_m[~face_mask] = 0
    if size != h:
        img_m = cv2.resize(img_m, (size, size), interpolation=cv2.INTER_LINEAR)
        tex_m = cv2.resize(tex_m, (size, size), interpolation=cv2.INTER_LINEAR)
    x = torch.from_numpy(to_model_input(img_m, tex_m)).to(device)
    logits = model(x)
    pred = logits.argmax(1)[0].cpu().numpy().astype(np.uint8)
    if size != h:
        pred = cv2.resize(pred, (w, h), interpolation=cv2.INTER_NEAREST)
    return pred.astype(bool)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--size", type=int, default=1024)
    ap.add_argument("--out", default=None, help="write per-image + summary JSON here")
    a = ap.parse_args()

    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    model = load_unet(a.ckpt, device)
    ids = sorted(p.stem for p in (DATA / "images").glob("*.jpg"))
    pooled = np.zeros(4, dtype=np.int64)
    per_image = []
    for i in ids:
        bgr = cv2.imread(str(DATA / "images" / f"{i}.jpg"))
        gt = cv2.imread(str(DATA / "masks" / f"{i}.png"), 0) > 0
        face = authors_mask(np.load(DATA / "parsed" / f"{i}.npy"))
        pred = predict(model, bgr, face, a.size, device)
        c = metrics.seg_counts(pred, gt)
        pooled += c
        s = metrics.seg_scores(*c)
        per_image.append({"id": i, **{k: round(v, 4) for k, v in s.items()}, "gt_px": int(gt.sum()), "pred_px": int(pred.sum())})
        print(f"{i}  jsi {s['jsi']:.3f}  f1 {s['f1']:.3f}  gt {int(gt.sum()):5d}px  pred {int(pred.sum()):5d}px")

    mean = {k: float(np.mean([r[k] for r in per_image])) for k in ("jsi", "f1", "acc")}
    pooled_s = metrics.seg_scores(*[int(x) for x in pooled])
    print(f"\nN={len(ids)} images @ {a.size}px   mean-per-image: " + "  ".join(f"{k} {v:.4f}" for k, v in mean.items()))
    print("pooled over all pixels:       " + "  ".join(f"{k} {v:.4f}" for k, v in pooled_s.items()))
    print("paper (full test set, N=100): jsi 0.4831  f1 0.6442  acc 0.9957")
    if a.out:
        Path(a.out).write_text(json.dumps({"n": len(ids), "size": a.size, "mean": mean, "pooled": pooled_s, "images": per_image}, indent=2))


if __name__ == "__main__":
    main()
