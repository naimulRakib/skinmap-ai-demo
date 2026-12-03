import numpy as np
import torch

from acne.data import build_targets
from acne.decode import decode, to_boxes
from acne.model import AcneNet, STRIDE


def test_targets_peak_at_centres_with_matching_regression():
    les = np.array([[40.0, 24.0, 12.0], [100.0, 60.0, 6.0]], np.float32)
    heat, reg, mask = build_targets(les, 32, 32)
    assert heat.max() == 1.0 and mask.sum() == 2
    iy, ix = int(24 / STRIDE), int(40 / STRIDE)
    assert heat[0, iy, ix] == 1.0 and mask[iy, ix] == 1.0
    assert abs(np.exp(reg[0, iy, ix]) - 12 / STRIDE) < 1e-5           # log-radius target in output cells
    assert abs(reg[1, iy, ix] - (40 / STRIDE - ix)) < 1e-6            # sub-cell offset


def test_targets_ignore_out_of_range_and_handle_empty():
    heat, reg, mask = build_targets(np.zeros((0, 3), np.float32), 8, 8)
    assert heat.sum() == 0 and mask.sum() == 0
    heat, _, mask = build_targets(np.array([[1000.0, 1000.0, 5.0]], np.float32), 8, 8)
    assert mask.sum() == 0


def test_decode_inverts_targets():
    les = np.array([[41.5, 25.0, 10.0], [90.0, 70.0, 5.0], [20.0, 100.0, 8.0]], np.float32)
    heat, reg, mask = build_targets(les, 32, 32)
    logit = np.log(np.clip(heat[0], 1e-4, 1 - 1e-4) / (1 - np.clip(heat[0], 1e-4, 1 - 1e-4)))
    cx, cy, r, s = decode(logit, reg[0], reg[1:])
    assert len(cx) == 3 and (s > 0.99).all()
    found = sorted(zip(np.round(cx, 1), np.round(cy, 1), np.round(r, 1)))
    want = sorted((float(a), float(b), float(c)) for a, b, c in les)
    for f, w in zip(found, want):
        assert max(abs(np.array(f) - np.array(w))) < 0.2
    assert to_boxes(cx, cy, r).shape == (3, 4)


def test_decode_nms_and_threshold():
    logit = np.full((8, 8), -8.0, np.float32)
    logit[3, 3] = 2.0; logit[3, 4] = 1.0     # neighbouring cell is suppressed
    logit[6, 6] = -1.0                       # p = 0.27 survives thr 0.05, not thr 0.5
    z = np.zeros((8, 8), np.float32)
    assert len(decode(logit, z, np.zeros((2, 8, 8), np.float32), thr=0.05)[0]) == 2
    assert len(decode(logit, z, np.zeros((2, 8, 8), np.float32), thr=0.5)[0]) == 1


def test_model_shapes_and_variable_input_size():
    m = AcneNet().eval()
    for h, w in ((256, 320), (384, 384)):
        with torch.no_grad():
            heat, size, off = m(torch.zeros(1, 3, h, w))
        assert heat.shape == (1, 1, h // 4, w // 4) and size.shape == heat.shape and off.shape == (1, 2, h // 4, w // 4)
