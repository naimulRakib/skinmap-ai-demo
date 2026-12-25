"""Turn the app's expert-labelled Bangladeshi photos into training data in the same format as acne.prepare.

1. Experts label at /bn/label and press export  ->  .dataset/export.json (consensus of >= 2 experts, split by person)
2. python -m acne.prepare_bd                    ->  ml/data_bd/{images, annotations.json}
3. ACNE_DATA=data_bd python -m acne.train --init runs/acne/best.pt --lr 1e-4 --epochs 15 --out runs/acne_bd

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
MIN_PER_SPLIT = 1


def convert(dataset: Path, out: Path) -> list[dict]:
    export = json.loads((dataset / "export.json").read_text())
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
        records.append({"file": rec["file"], "split": rec["split"], "w": w, "h": h, "level": rec["severity"], "fitzpatrick": rec["fitzpatrick"],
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
    missing = [s for s in ("train", "val", "test") if splits[s] < MIN_PER_SPLIT]
    if missing:
        print(f"NOT ENOUGH DATA to train and judge a model: no images in {', '.join(missing)}. Collect more people.")


if __name__ == "__main__":
    main()
