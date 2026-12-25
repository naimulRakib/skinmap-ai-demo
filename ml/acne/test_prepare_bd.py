import json

import cv2
import numpy as np
import pytest

from acne.prepare_bd import FACE_H, convert, gaps
from acne.train_bd import judge


def _dataset(tmp_path):
    (tmp_path / "ds" / "images").mkdir(parents=True)
    cv2.imwrite(str(tmp_path / "ds" / "images" / "s-1.jpg"), np.full((500, 400, 3), 120, np.uint8))
    rec = {"file": "s-1.jpg", "split": "train", "severity": 2, "fitzpatrick": 5, "person": "p1", "faceHeight": 0.8, "experts": 2,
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


def test_gaps_count_people_not_photos():
    targets = {"people": {"train": 2, "val": 0, "test": 1}, "minPeoplePerTone": 2, "tones": [5]}
    rec = lambda person, split: {"person": person, "split": split, "fitzpatrick": 5}
    assert gaps([rec("a", "train")] * 10, targets) == ["train: 1 of 2 people", "test: 0 of 1 people", "Fitzpatrick 5: 1 of 2 people"]
    assert gaps([rec("a", "train"), rec("b", "train"), rec("c", "test")], targets) == []


def test_a_new_model_must_win_clearly_and_for_every_skin_tone():
    hit = (np.array([True]), np.array([0.9]), 1)
    miss = (np.array([False]), np.array([0.9]), 1)
    people, tones = [f"p{i}" for i in range(20)], [4] * 10 + [6] * 10
    assert judge([miss] * 20, [hit] * 20, people, tones, 5, 4, n=100)["better"]
    assert not judge([hit] * 20, [hit] * 20, people, tones, 5, 5, n=100)["better"]          # equal is not better
    assert not judge([miss] * 20, [hit] * 20, people, tones, 4, 5, n=100)["better"]         # counts got worse
    v = judge([miss] * 10 + [hit] * 9 + [miss], [hit] * 10 + [miss] * 3 + [hit] * 7, people, tones, 5, 4, n=100)
    assert v["worse_tones"] == [6] and not v["better"]                                      # better overall, worse on dark skin
