import numpy as np

from common import metrics as m


def test_seg_scores_perfect_and_disjoint():
    a = np.zeros((10, 10), bool); a[2:5, 2:5] = True
    assert m.seg_scores(*m.seg_counts(a, a))["jsi"] == 1.0
    b = np.zeros_like(a); b[7:9, 7:9] = True
    s = m.seg_scores(*m.seg_counts(a, b))
    assert s["jsi"] == 0.0 and s["f1"] == 0.0 and 0 < s["acc"] < 1


def test_seg_scores_known_values_and_valid_mask():
    gt = np.zeros((4, 4), bool); gt[0, :2] = True            # 2 px
    pred = np.zeros_like(gt); pred[0, 1:3] = True            # 2 px, 1 overlap
    tp, fp, fn, tn = m.seg_counts(pred, gt)
    assert (tp, fp, fn, tn) == (1, 1, 1, 13)
    s = m.seg_scores(tp, fp, fn, tn)
    assert abs(s["jsi"] - 1 / 3) < 1e-9 and abs(s["f1"] - 0.5) < 1e-9
    valid = np.zeros_like(gt); valid[0, :] = True            # only the first row counts
    assert m.seg_counts(pred, gt, valid) == (1, 1, 1, 1)


def test_iou_and_matching():
    a = np.array([[0, 0, 10, 10]]); b = np.array([[0, 0, 10, 10], [5, 0, 15, 10], [50, 50, 60, 60]])
    iou = m.iou_matrix(a, b)[0]
    assert iou[0] == 1.0 and abs(iou[1] - 1 / 3) < 1e-9 and iou[2] == 0.0
    tp, scores, n = m.match_detections([[0, 0, 10, 10], [1, 1, 11, 11]], [0.9, 0.8], [[0, 0, 10, 10]], 0.5)
    assert n == 1 and list(tp) == [True, False] and list(scores) == [0.9, 0.8]   # a GT can only be matched once


def test_average_precision_perfect_and_degraded():
    perfect = [(np.array([True, True]), np.array([0.9, 0.8]), 2)]
    assert abs(m.average_precision(perfect) - 1.0) < 1e-9
    # a confident false positive ranked first halves precision at both recall points
    bad = [(np.array([False, True, True]), np.array([0.95, 0.9, 0.8]), 2)]
    assert 0.5 < m.average_precision(bad) < 0.9
    assert m.average_precision([(np.array([], bool), np.array([]), 0)]) == 0.0
    assert m.average_precision([(np.array([False]), np.array([0.5]), 3)]) == 0.0   # nothing found


def test_precision_recall_f1_thresholding():
    pi = [(np.array([True, False, True]), np.array([0.9, 0.6, 0.3]), 2)]
    p, r, f1 = m.precision_recall_f1(pi, 0.5)
    assert abs(p - 0.5) < 1e-9 and abs(r - 0.5) < 1e-9 and abs(f1 - 0.5) < 1e-9
    p, r, _ = m.precision_recall_f1(pi, 0.0)
    assert abs(r - 1.0) < 1e-9
