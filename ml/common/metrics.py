"""Metrics shared by the acne and wrinkle evaluations (pure numpy, unit-tested)."""
from __future__ import annotations

import numpy as np


# ── segmentation ──────────────────────────────────────────────────────────
def seg_counts(pred: np.ndarray, gt: np.ndarray, valid: np.ndarray | None = None) -> tuple[int, int, int, int]:
    """TP, FP, FN, TN for boolean masks, optionally restricted to `valid` pixels."""
    pred, gt = pred.astype(bool), gt.astype(bool)
    if valid is not None:
        v = valid.astype(bool)
        pred, gt = pred & v, gt & v
        total = int(v.sum())
    else:
        total = pred.size
    tp = int((pred & gt).sum())
    fp = int((pred & ~gt).sum())
    fn = int((~pred & gt).sum())
    return tp, fp, fn, total - tp - fp - fn


def seg_scores(tp: int, fp: int, fn: int, tn: int) -> dict[str, float]:
    jsi = tp / (tp + fp + fn) if tp + fp + fn else 1.0
    f1 = 2 * tp / (2 * tp + fp + fn) if 2 * tp + fp + fn else 1.0
    acc = (tp + tn) / max(1, tp + fp + fn + tn)
    return {"jsi": jsi, "f1": f1, "acc": acc}


# ── detection (boxes as x1, y1, x2, y2) ───────────────────────────────────
def iou_matrix(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    if len(a) == 0 or len(b) == 0:
        return np.zeros((len(a), len(b)))
    ix1 = np.maximum(a[:, None, 0], b[None, :, 0]); iy1 = np.maximum(a[:, None, 1], b[None, :, 1])
    ix2 = np.minimum(a[:, None, 2], b[None, :, 2]); iy2 = np.minimum(a[:, None, 3], b[None, :, 3])
    inter = np.clip(ix2 - ix1, 0, None) * np.clip(iy2 - iy1, 0, None)
    area_a = (a[:, 2] - a[:, 0]) * (a[:, 3] - a[:, 1])
    area_b = (b[:, 2] - b[:, 0]) * (b[:, 3] - b[:, 1])
    return inter / np.maximum(area_a[:, None] + area_b[None, :] - inter, 1e-9)


def match_detections(pred_boxes, pred_scores, gt_boxes, iou_thr: float):
    """Greedy match by descending score. Returns (is_tp per prediction in score order, n_gt)."""
    order = np.argsort(-np.asarray(pred_scores))
    pb = np.asarray(pred_boxes, dtype=float).reshape(-1, 4)[order]
    gb = np.asarray(gt_boxes, dtype=float).reshape(-1, 4)
    ious = iou_matrix(pb, gb)
    taken = np.zeros(len(gb), bool)
    tp = np.zeros(len(pb), bool)
    for i in range(len(pb)):
        if ious.shape[1] == 0:
            break
        cand = np.where(~taken, ious[i], -1)
        j = int(np.argmax(cand))
        if cand[j] >= iou_thr:
            taken[j] = True
            tp[i] = True
    return tp, np.asarray(pred_scores, dtype=float)[order], len(gb)


def average_precision(per_image: list[tuple[np.ndarray, np.ndarray, int]]) -> float:
    """AP (all-point interpolation) over a dataset. per_image: [(is_tp, scores, n_gt), ...]."""
    scores = np.concatenate([s for _, s, _ in per_image]) if per_image else np.array([])
    tps = np.concatenate([t for t, _, _ in per_image]) if per_image else np.array([], bool)
    n_gt = sum(n for _, _, n in per_image)
    if n_gt == 0:
        return 0.0
    order = np.argsort(-scores)
    tp_c = np.cumsum(tps[order]); fp_c = np.cumsum(~tps[order])
    recall = tp_c / n_gt
    precision = tp_c / np.maximum(tp_c + fp_c, 1)
    mrec = np.concatenate([[0.0], recall, [1.0]]); mpre = np.concatenate([[0.0], precision, [0.0]])
    for i in range(len(mpre) - 2, -1, -1):
        mpre[i] = max(mpre[i], mpre[i + 1])
    idx = np.where(mrec[1:] != mrec[:-1])[0]
    return float(np.sum((mrec[idx + 1] - mrec[idx]) * mpre[idx + 1]))


def precision_recall_f1(per_image, score_thr: float) -> tuple[float, float, float]:
    tp = fp = n_gt = 0
    for is_tp, scores, n in per_image:
        keep = scores >= score_thr
        tp += int(is_tp[keep].sum()); fp += int((~is_tp[keep]).sum()); n_gt += n
    p = tp / max(tp + fp, 1); r = tp / max(n_gt, 1)
    return p, r, (2 * p * r / (p + r) if p + r else 0.0)
