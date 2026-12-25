"""Turn the app's expert-labelled Bangladeshi photos into training data in the same format as acne.prepare.

1. Experts label at /bn/label and press export  ->  .dataset/export.json (consensus of >= 2 experts, split by person)
2. python -m acne.prepare_bd                    ->  ml/data_bd/{images, annotations.json}
3. python -m acne.train_bd                     ->  does step 2, fine-tunes, compares with the current model

Every photo is scaled so the face is 745 px tall, the scale the detector was trained at (see README).
The output folder is rebuilt on every run, so withdrawn photos disappear from it.
"""
from __future__ import annotations

import argparse
import json
import shutil
from collections import Counter
from pathlib import Path

import cv2

ROOT = Path(__file__).resolve().parents[2]
FACE_H = 745.0
TARGETS = ROOT / "src" / "content" / "training-targets.json"   # shared with the progress bars on /bn/label


def gaps(records: list[dict], targets: dict | None = None) -> list[str]:
    """What is still missing before a model may be trained and judged. Counts PEOPLE: ten photos of one face are one person."""
    t = targets or json.loads(TARGETS.read_text())
    people = lambda f: len({r["person"] for r in records if f(r)})
    out = []
    for split, need in t["people"].items():
        have = people(lambda r: r["split"] == split)
        if have < need:
            out.append(f"{split}: {have} of {need} people")
    for tone in t["tones"]:
        have = people(lambda r: r["fitzpatrick"] == tone)
        if have < t["minPeoplePerTone"]:
            out.append(f"Fitzpatrick {tone}: {have} of {t['minPeoplePerTone']} people")
    return out


def convert(dataset: Path, out: Path, name: str = "export.json") -> list[dict]:
    export = json.loads((dataset / name).read_text())
    if out.exists():
        if any(p.name not in ("images", "annotations.json") for p in out.iterdir()):
            raise SystemExit(f"{out} holds other files; refusing to replace it")
        shutil.rmtree(out)
    (out / "images").mkdir(parents=True)
    records = []
    for rec in export["images"]:
        im = cv2.imread(str(dataset / "images" / rec["file"]))
        if im is None:
            raise SystemExit(f"cannot read {rec['file']}: export again after withdrawals")
        s = FACE_H / (rec["faceHeight"] * im.shape[0])
        im = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
        h, w = im.shape[:2]
        cv2.imwrite(str(out / "images" / rec["file"]), im, [cv2.IMWRITE_JPEG_QUALITY, 92])
        records.append({"file": rec["file"], "split": rec["split"], "w": w, "h": h, "level": rec["severity"], "fitzpatrick": rec["fitzpatrick"], "person": rec["person"],
                        "lesions": [[round(q["x"] * w, 2), round(q["y"] * h, 2), round(q["r"] * w, 2)] for q in rec["acne"]]})
    (out / "annotations.json").write_text(json.dumps({"source": "skinmap-bd", "images": records}))
    return records


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", type=Path, default=ROOT / ".dataset")
    ap.add_argument("--out", type=Path, default=ROOT / "ml" / "data_bd")
    a = ap.parse_args()
    if not (a.dataset / "export.json").exists():
        raise SystemExit("no export yet: open /bn/label and press export")
    recs = convert(a.dataset, a.out)
    splits = Counter(r["split"] for r in recs)
    print("images per split:", dict(splits))
    print("per Fitzpatrick type:", dict(sorted(Counter(r["fitzpatrick"] for r in recs).items())))
    missing = gaps(recs)
    if missing:
        print("NOT ENOUGH DATA to train and judge a model:", *missing, sep="\n  ")


if __name__ == "__main__":
    main()
