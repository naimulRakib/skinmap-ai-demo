"""Draws a SYNTHETIC labelled face set for demonstrations: no real person, no real photo.

    python tools/synth_bd.py --out ../.demo-data/dataset

Writes the same index.json + images/ as the app does, with two simulated experts who sometimes miss or misplace a mark, so the
agreement rules, the progress bars, the export and the training code run on something realistic in shape. Every sample carries
"synthetic": true, and the app never mixes such samples into a real export. Results on it say nothing about real skin.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
W, H, FACE = 400, 500, 0.8
TONES = {3: (198, 150, 112), 4: (168, 118, 82), 5: (124, 82, 55), 6: (84, 55, 40)}   # RGB
KINDS = {"comedone": (0.008, (-60, -55, -45)), "papule": (0.013, (18, -38, -30)), "pustule": (0.013, (45, 40, 5)), "nodule": (0.02, (-5, -50, -35)), "pih": (0.013, (-38, -34, -26))}
DIVISIONS = ["dhaka", "chattogram", "rajshahi", "khulna", "barishal", "sylhet", "rangpur", "mymensingh"]
AGES = ["18-24", "25-34", "35-44", "45+"]
NOW = "2026-12-25T06:00:00.000Z"


def split_of(person: str) -> str:   # same rule as splitOf() in src/server/labeling/store.ts
    b = hashlib.sha256(f"split:{person}".encode()).digest()[0] / 256
    return "train" if b < 0.7 else "val" if b < 0.8 else "test"


def draw(rng: np.random.Generator, tone: int) -> tuple[np.ndarray, list[dict]]:
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    img = np.ones((H, W, 3), np.float32) * rng.uniform(150, 225, 3)
    skin = np.array(TONES[tone], np.float32) + rng.normal(0, 7, 3)
    cx, cy, rx, ry = W / 2 + rng.uniform(-8, 8), H / 2, W * rng.uniform(.34, .39), H * FACE / 2
    d = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2
    light = 1 + .16 * np.cos((xx - cx) / rx * 1.3 + rng.uniform(-.8, .8)) - .16 * d
    face = skin * light[..., None]
    blotch = cv2.GaussianBlur(rng.normal(0, 1, (H, W)).astype(np.float32), (0, 0), 14)
    face += (blotch / blotch.std() * 4)[..., None] + rng.normal(0, 3.2, (H, W, 1))
    m = np.clip((1.02 - d) * 22, 0, 1)[..., None]
    img = img * (1 - m) + face * m
    for sx in (-1, 1):   # eyes and brows
        ex, ey = int(cx + sx * rx * .43), int(cy - ry * .15)
        cv2.ellipse(img, (ex, ey), (23, 9), 0, 0, 360, (238, 234, 228), -1, cv2.LINE_AA)
        cv2.circle(img, (ex, ey), 8, (45, 30, 22), -1, cv2.LINE_AA)
        cv2.ellipse(img, (ex, ey - 16), (30, 9), 0, 200, 340, (40, 28, 22), 5, cv2.LINE_AA)
    cv2.ellipse(img, (int(cx), int(cy + ry * .22)), (15, 8), 0, 0, 180, tuple(float(v) for v in skin * .7), 3, cv2.LINE_AA)
    cv2.ellipse(img, (int(cx), int(cy + ry * .47)), (36, 11), 0, 0, 360, tuple(float(v) for v in skin * np.array([.82, .58, .58])), -1, cv2.LINE_AA)
    marks = []
    for _ in range(int(rng.choice([rng.integers(0, 5), rng.integers(4, 16), rng.integers(14, 30)], p=[.35, .45, .2]))):
        for _ in range(20):
            a, q = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform(.02, .74))
            x, y = cx + np.cos(a) * q * rx, cy + np.sin(a) * q * ry
            clear = all(np.hypot(x - cx - s * rx * .43, y - cy + ry * .18) > 38 for s in (-1, 1)) and np.hypot(x - cx, (y - cy - ry * .47) * 2) > 48
            if clear and all(np.hypot(x - o["x"] * W, y - o["y"] * H) > 15 for o in marks):
                break
        else:
            continue
        cls = str(rng.choice(list(KINDS), p=[.2, .36, .16, .08, .2]))
        r0, col = KINDS[cls]
        r = r0 * W * rng.uniform(.8, 1.3)
        g = np.exp(-(((xx - x) ** 2 + (yy - y) ** 2) / (2 * (r * .55) ** 2)) ** 1.5)[..., None]
        ring = np.exp(-((np.hypot(xx - x, yy - y) - r) ** 2) / (2 * (r * .35) ** 2))[..., None]
        img += g * np.array(col, np.float32) * rng.uniform(.6, 1.1) + (ring * np.array([10, -16, -12], np.float32) if cls in ("pustule", "nodule") else 0)
        marks.append({"x": round(float(x / W), 5), "y": round(float(y / H), 5), "r": round(float(r / W), 5), "cls": cls})
    for _ in range(int(rng.integers(0, 5))):   # moles: not acne, a detector must learn to leave them
        a, q = rng.uniform(0, 2 * np.pi), np.sqrt(rng.uniform(.05, .7))
        cv2.circle(img, (int(cx + np.cos(a) * q * rx), int(cy + np.sin(a) * q * ry)), 2, (38, 26, 22), -1, cv2.LINE_AA)
    img = cv2.GaussianBlur(np.clip(img, 0, 255).astype(np.uint8), (0, 0), .7)
    cv2.putText(img, "SYNTHETIC", (W - 92, H - 8), cv2.FONT_HERSHEY_SIMPLEX, .42, (70, 70, 70), 1, cv2.LINE_AA)
    return img, marks


def expert(rng: np.random.Generator, name: str, marks: list[dict], tone: int) -> dict:
    seen = [{**m, "x": round(float(np.clip(m["x"] + rng.normal(0, .0015), 0, 1)), 5), "y": round(float(np.clip(m["y"] + rng.normal(0, .0015), 0, 1)), 5)} for m in marks if rng.random() > .05]
    n = sum(m["cls"] != "pih" for m in marks)
    return {"expertId": name, "labeledAt": NOW, "usable": True, "severity": 0 if n == 0 else 1 if n <= 5 else 2 if n <= 20 else 3, "fitzpatrick": tone, "lesions": seen, "note": ""}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", type=Path, required=True)
    ap.add_argument("--open", type=int, default=6, help="extra photos left for a second opinion, to label live")
    a = ap.parse_args()
    index = a.out / "index.json"
    if index.exists():
        raise SystemExit(f"{index} exists; delete the demo data first (npm run demo:reset)")
    (a.out / "images").mkdir(parents=True, exist_ok=True)
    targets = json.loads((ROOT / "src" / "content" / "training-targets.json").read_text())
    rng, samples, count, k = np.random.default_rng(7), [], {"train": 0, "val": 0, "test": 0}, 0
    while any(count[s] < n for s, n in targets["people"].items()) or k < a.open:
        person = f"synthetic-{len(samples):04d}"
        split, tone = split_of(person), 3 + len(samples) % 4
        img, marks = draw(rng, tone)
        sid = f"synth-{len(samples) + 1}"
        cv2.imwrite(str(a.out / "images" / f"{sid}.jpg"), img[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 92])
        labels = [expert(rng, "synthetic-expert-1", marks, tone)]
        if k < a.open:
            k += 1
        else:
            labels.append(expert(rng, "synthetic-expert-2", marks, tone))
            count[split] += 1
        ai = [{**m, "r": max(.01, m["r"]), "cls": "other"} for m in marks if rng.random() > .3]
        samples.append({"id": sid, "synthetic": True, "consentVersion": "training-v1", "contributorId": person, "division": DIVISIONS[len(samples) % 8], "ageBand": AGES[len(samples) % 4],
                        "faceHeight": FACE, "aiLesions": ai, "createdAt": NOW, "withdrawHash": "0" * 64, "labels": labels})
    index.write_text(json.dumps({"version": 1, "samples": samples, "demoLabels": {}}))
    print(f"{len(samples)} synthetic people drawn, ready per split: {count}")


if __name__ == "__main__":
    main()
