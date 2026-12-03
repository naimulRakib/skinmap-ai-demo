"""Assemble the wrinkle evaluation set under ml/data/ffhq_test/ (non-commercial data: CC BY-NC-SA 4.0).

For each ID in the authors' test_file_lists.txt (100 images) it collects:
  images/<id>.jpg   FFHQ 1024x1024 face (pulled by row index from the pravsels/FFHQ_1024 mirror, whose row == FFHQ id;
                    the alignment was verified by overlaying the manual masks)
  masks/<id>.png    manual wrinkle mask (FFHQ-Wrinkle)
  parsed/<id>.npy   BiSeNet face-parsing labels (512x512) used by the authors to mask non-skin regions

Run:  python -m wrinkle.fetch_eval_data
"""
from __future__ import annotations

import io
import json
import shutil
import time
import zipfile
from pathlib import Path

import gdown
import requests

DATA = Path(__file__).resolve().parents[1] / "data" / "ffhq_test"
MANUAL_ZIP_ID = "1vzbx847hq1hgKjMtMmxLzmzLrYb4t0QX"
PARSED_ZIP_ID = "1Oje4gsfgsScBfLMwP-OobgoFK-DHOGqc"
TEST_LIST_URL = "https://raw.githubusercontent.com/labhai/ffhq-wrinkle-dataset/main/test_file_lists.txt"
MIRROR_ROWS = 3700  # pravsels/FFHQ_1024 only holds FFHQ ids 0..3699; later test ids need other (~1 GB/shard) mirrors
ROWS_URL = "https://datasets-server.huggingface.co/rows?dataset=pravsels/FFHQ_1024&config=default&split=train&offset={i}&length=1"


def _get(url: str, tries: int = 5) -> bytes:
    for k in range(tries):
        try:
            r = requests.get(url, timeout=60)
            r.raise_for_status()
            return r.content
        except requests.RequestException:
            if k == tries - 1:
                raise
            time.sleep(2 * (k + 1))
    raise RuntimeError("unreachable")


def main() -> None:
    all_ids = [l.strip() for l in _get(TEST_LIST_URL).decode().splitlines() if l.strip()]
    ids = [i for i in all_ids if int(i) < MIRROR_ROWS]
    print(f"{len(ids)} of the authors' {len(all_ids)} test images are available from the mirror (ids < {MIRROR_ROWS})")
    for sub in ("images", "masks", "parsed"):
        (DATA / sub).mkdir(parents=True, exist_ok=True)

    tmp = DATA / "_tmp"
    tmp.mkdir(exist_ok=True)
    for name, gid in (("manual.zip", MANUAL_ZIP_ID), ("parsed.zip", PARSED_ZIP_ID)):
        if not (tmp / name).exists():
            gdown.download(id=gid, output=str(tmp / name), quiet=True)
    wanted = set(ids)
    with zipfile.ZipFile(tmp / "manual.zip") as z:
        for n in z.namelist():
            if n.endswith(".png") and Path(n).stem in wanted:
                (DATA / "masks" / Path(n).name).write_bytes(z.read(n))
    with zipfile.ZipFile(tmp / "parsed.zip") as z:
        for n in z.namelist():
            if n.endswith(".npy") and Path(n).stem in wanted:
                (DATA / "parsed" / Path(n).name).write_bytes(z.read(n))
    shutil.rmtree(tmp)

    for k, i in enumerate(ids):
        out = DATA / "images" / f"{i}.jpg"
        if out.exists():
            continue
        row = json.loads(_get(ROWS_URL.format(i=int(i))))["rows"][0]["row"]["image"]["src"]
        out.write_bytes(_get(row))
        if k % 20 == 0:
            print(f"{k}/{len(ids)} images")
    print("done:", len(list((DATA / "images").glob("*.jpg"))), "images,", len(list((DATA / "masks").glob("*.png"))), "masks,", len(list((DATA / "parsed").glob("*.npy"))), "parsed")


if __name__ == "__main__":
    main()
