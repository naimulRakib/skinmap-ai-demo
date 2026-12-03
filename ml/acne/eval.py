"""Evaluate AcneNet: detection AP/F1, lesion counting error, and severity grading derived from the count.

Boxes are the squares circumscribing the annotated lesion circles. Severity uses the Hayashi count bands used by
ACNE04: 0-5 mild, 6-20 moderate, 21-50 severe, >50 very severe.

    python -m acne.eval --ckpt runs/acne/best.pt --split test --thr 0.3
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import cv2
import numpy as np
import torch

from acne.data import DATA, load_records
from acne.decode import decode, to_boxes
from acne.model import AcneNet, normalise
from common import metrics

THR_GRID = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6]


def hayashi(count: float) -> int:
    return 0 if count <= 5 else 1 if count <= 20 else 2 if count <= 50 else 3


@torch.inference_mode()
def raw_predictions(model: AcneNet, split: str, device, limit: int | None = None):
    """Runs the network on each image once (full resolution) and returns per-image candidates at a low threshold."""
    model.eval()
    out = []
    for rec in load_records(split)[:limit]:
        img = cv2.cvtColor(cv2.imread(str(DATA / "images" / rec["file"])), cv2.COLOR_BGR2RGB)
        h, w = img.shape[:2]
        img = cv2.copyMakeBorder(img, 0, (-h) % 32, 0, (-w) % 32, cv2.BORDER_CONSTANT, value=(124, 116, 104))
        x = normalise(torch.from_numpy(img).permute(2, 0, 1)[None].to(device))
        heat, size, off = (t[0].float().cpu().numpy() for t in model(x))
        cx, cy, r, s = decode(heat[0], size[0], off, thr=THR_GRID[0])
        out.append({"rec": rec, "cx": cx, "cy": cy, "r": r, "s": s})
    return out


def score(preds, thr: float, iou_thrs=(0.5, 0.3)) -> dict:
    res: dict = {"thr": thr, "n_images": len(preds)}
    gt_counts, pr_counts, levels = [], [], []
    per_iou = {t: [] for t in iou_thrs}
    for p in preds:
        keep = p["s"] >= THR_GRID[0]
        boxes = to_boxes(p["cx"][keep], p["cy"][keep], p["r"][keep])
        gt = np.array(p["rec"]["lesions"], np.float32).reshape(-1, 3)
        gt_boxes = np.stack([gt[:, 0] - gt[:, 2], gt[:, 1] - gt[:, 2], gt[:, 0] + gt[:, 2], gt[:, 1] + gt[:, 2]], 1) if len(gt) else np.zeros((0, 4))
        for t in iou_thrs:
            per_iou[t].append(metrics.match_detections(boxes, p["s"][keep], gt_boxes, t))
        gt_counts.append(len(gt)); pr_counts.append(int((p["s"] >= thr).sum())); levels.append(p["rec"].get("level"))
    for t in iou_thrs:
        res[f"ap@{t}"] = round(metrics.average_precision(per_iou[t]), 4)
        pr, rc, f1 = metrics.precision_recall_f1(per_iou[t], thr)
        res[f"p@{t}"], res[f"r@{t}"], res[f"f1@{t}"] = round(pr, 4), round(rc, 4), round(f1, 4)
    g, q = np.array(gt_counts, float), np.array(pr_counts, float)
    res["count_mae"] = round(float(np.abs(g - q).mean()), 3)
    res["count_corr"] = round(float(np.corrcoef(g, q)[0, 1]), 4) if g.std() > 0 and q.std() > 0 else None
    res["gt_count_mean"], res["pred_count_mean"] = round(float(g.mean()), 2), round(float(q.mean()), 2)
    res["severity_acc_vs_gt_counts"] = round(float(np.mean([hayashi(a) == hayashi(b) for a, b in zip(g, q)])), 4)
    res["severity_within_one"] = round(float(np.mean([abs(hayashi(a) - hayashi(b)) <= 1 for a, b in zip(g, q)])), 4)
    return res


def best_threshold(preds) -> float:
    return max(THR_GRID, key=lambda t: score(preds, t)["f1@0.3"])


def load_model(ckpt: str, device) -> AcneNet:
    model = AcneNet()
    model.load_state_dict(torch.load(ckpt, map_location="cpu", weights_only=True))   # tensors only
    return model.to(device).eval()


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--split", default="test")
    ap.add_argument("--thr", type=float, default=None, help="score threshold; default: best F1@0.3 on the val split")
    ap.add_argument("--out", default=None)
    a = ap.parse_args()
    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    model = load_model(a.ckpt, device)
    thr = a.thr if a.thr is not None else best_threshold(raw_predictions(model, "val", device))
    res = score(raw_predictions(model, a.split, device), thr)
    print(json.dumps(res, indent=2))
    if a.out:
        Path(a.out).write_text(json.dumps(res, indent=2))


if __name__ == "__main__":
    main()
