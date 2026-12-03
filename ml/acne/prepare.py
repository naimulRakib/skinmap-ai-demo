"""Prepare ACNE04 (Wu et al., ICCV 2019) with the Acne04-v2 lesion annotations (Gazeau et al., MICCAI 2024).

Images are downscaled once to a fixed width (decoding 3112x3456 JPEGs every epoch would dominate training time),
lesion circles are rescaled, implausible annotations are dropped, and the official fold-0 split is applied.
Data licence: ACNE04 is free for academic use only; Acne04-v2 labels carry no stated licence. Non-commercial demo use.

    python -m acne.prepare --raw <.../Classification> --ann <Acne04-v2_annotations.json>
"""
from __future__ import annotations

import argparse
import json
import random
from pathlib import Path

import cv2

OUT = Path(__file__).resolve().parents[1] / "data" / "acne"
WIDTH = 896                 # all images are resized to this width (height follows the aspect ratio)
MIN_R, MAX_R = 2.0, 120.0   # original-pixel radius limits: the raw labels contain radii 1 and 5481
VAL_FRACTION = 0.10


def read_list(p: Path) -> dict[str, int]:
    """'levle0_0.jpg  0  3' -> {file: severity level}"""
    out = {}
    for line in p.read_text().split("\n"):
        parts = line.split()
        if parts:
            out[parts[0]] = int(parts[1])
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw", required=True, help="Classification/ folder from ACNE04 (JPEGImages + NNEW_*.txt)")
    ap.add_argument("--ann", required=True, help="Acne04-v2_annotations.json")
    ap.add_argument("--fold", type=int, default=0)
    a = ap.parse_args()
    raw = Path(a.raw)

    ann = json.loads(Path(a.ann).read_text())
    by_image: dict[int, list[dict]] = {}
    for x in ann["annotations"]:
        by_image.setdefault(x["image_id"], []).append(x)

    trainval = read_list(raw / f"NNEW_trainval_{a.fold}.txt")
    test = read_list(raw / f"NNEW_test_{a.fold}.txt")

    (OUT / "images").mkdir(parents=True, exist_ok=True)
    rng = random.Random(0)
    names = sorted(n for n in (i["file_name"] for i in ann["images"]) if n in trainval)
    rng.shuffle(names)
    n_val = int(len(names) * VAL_FRACTION)
    val_set = set(names[:n_val])

    records, dropped, kept = [], 0, 0
    for img in ann["images"]:
        name = img["file_name"]
        split = "test" if name in test else ("val" if name in val_set else ("train" if name in trainval else None))
        if split is None:
            continue
        im = cv2.imread(str(raw / "JPEGImages" / name))
        h0, w0 = im.shape[:2]
        assert (w0, h0) == (img["width"], img["height"]), (name, (w0, h0), (img["width"], img["height"]))
        s = WIDTH / w0
        im = cv2.resize(im, (WIDTH, round(h0 * s)), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(OUT / "images" / name), im, [cv2.IMWRITE_JPEG_QUALITY, 92])

        lesions = []
        for x in by_image.get(img["id"], []):
            cx, cy = x["coordinates"]
            r = x["radius"]
            if not (MIN_R <= r <= MAX_R) or not (0 <= cx < w0 and 0 <= cy < h0):
                dropped += 1
                continue
            lesions.append([round(cx * s, 2), round(cy * s, 2), round(r * s, 2)])
        kept += len(lesions)
        level = (trainval.get(name) if split != "test" else test.get(name))
        records.append({"file": name, "split": split, "w": im.shape[1], "h": im.shape[0], "level": level, "lesions": lesions})

    (OUT / "annotations.json").write_text(json.dumps({"width": WIDTH, "fold": a.fold, "images": records}))
    from collections import Counter
    print("images per split:", dict(Counter(r["split"] for r in records)))
    print(f"lesions kept {kept}, dropped {dropped} (radius outside {MIN_R}-{MAX_R} px or centre outside image)")
    for sp in ("train", "val", "test"):
        c = [len(r["lesions"]) for r in records if r["split"] == sp]
        print(f"  {sp}: {len(c)} images, lesions/image mean {sum(c)/max(len(c),1):.1f} max {max(c, default=0)}")


if __name__ == "__main__":
    main()
