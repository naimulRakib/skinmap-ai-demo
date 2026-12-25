import json

import cv2
import numpy as np
import pytest

from acne.prepare_bd import FACE_H, convert


def _dataset(tmp_path):
    (tmp_path / "ds" / "images").mkdir(parents=True)
    cv2.imwrite(str(tmp_path / "ds" / "images" / "s-1.jpg"), np.full((500, 400, 3), 120, np.uint8))
    rec = {"file": "s-1.jpg", "split": "train", "severity": 2, "fitzpatrick": 5, "faceHeight": 0.8, "experts": 2,
           "acne": [{"x": 0.5, "y": 0.25, "r": 0.02, "cls": "papule"}], "pigment": []}
    (tmp_path / "ds" / "export.json").write_text(json.dumps({"version": 1, "images": [rec]}))
    return tmp_path / "ds", tmp_path / "out"


def test_scales_face_and_lesions_together(tmp_path):
    ds, out = _dataset(tmp_path)
    r = convert(ds, out)[0]
    assert abs(r["h"] * 0.8 - FACE_H) < 2
    x, y, rad = r["lesions"][0]
    assert abs(x / r["w"] - 0.5) < 1e-3 and abs(y / r["h"] - 0.25) < 1e-3 and abs(rad / r["w"] - 0.02) < 1e-3


def test_rebuild_drops_withdrawn_photos_but_never_foreign_files(tmp_path):
    ds, out = _dataset(tmp_path)
    convert(ds, out)
    (ds / "export.json").write_text(json.dumps({"version": 1, "images": []}))
    convert(ds, out)
    assert list((out / "images").iterdir()) == []
    (out / "notes.txt").write_text("mine")
    with pytest.raises(SystemExit):
        convert(ds, out)
