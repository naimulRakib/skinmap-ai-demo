"""The whole Bangladeshi model in one command, after pressing export on /bn/label:

    python -m acne.train_bd              prepare -> check there is enough data -> fine-tune -> compare on the BD test people
    python -m acne.train_bd --demo       the same on the DRAWN demo faces (.demo-data); never installs, says nothing about real skin
    python -m acne.train_bd --install    the same, then put the new model into services/vision, only if it is better

"Better" = a higher AP on the Bangladeshi test people in at least 95% of 1,000 resamples of those people, a count error that
is not larger, and no skin tone that got clearly worse. The replaced model is kept as acne.previous.{onnx,json}.
Photos withdrawn after training stay in the installed weights: withdrawal applies from the next training run.
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

import numpy as np

from acne.prepare_bd import ROOT, convert, gaps

ML = ROOT / "ml"
TONE_DROP = 0.05


def judge(old: list, new: list, people: list[str], tones: list[int], old_mae: float, new_mae: float, n: int = 1000, seed: int = 0) -> dict:
    """old / new: per test image (is_tp, scores, n_gt), same order. Resamples people, not photos: photos of one face are not independent."""
    from common.metrics import average_precision as ap
    by = defaultdict(list)
    for i, p in enumerate(people):
        by[p].append(i)
    keys, rng, wins = sorted(by), np.random.default_rng(seed), 0
    for _ in range(n):
        idx = [i for k in rng.choice(len(keys), len(keys)) for i in by[keys[k]]]
        wins += ap([new[i] for i in idx]) > ap([old[i] for i in idx])
    per_tone = {}
    for t in sorted(set(tones)):
        idx = [i for i, x in enumerate(tones) if x == t]
        if sum(old[i][2] for i in idx):   # AP needs at least one labelled lesion
            per_tone[t] = {"old": round(ap([old[i] for i in idx]), 4), "new": round(ap([new[i] for i in idx]), 4)}
    worse = [t for t, v in per_tone.items() if v["new"] < v["old"] - TONE_DROP]
    share = wins / n
    return {"old_ap": round(ap(old), 4), "new_ap": round(ap(new), 4), "new_wins": round(share, 3), "old_count_mae": old_mae, "new_count_mae": new_mae,
            "per_tone": per_tone, "worse_tones": worse, "better": bool(share >= 0.95 and new_mae <= old_mae and not worse)}


def evaluate(ckpt: Path) -> tuple[list, dict, list[dict]]:
    import torch
    from acne import eval as ev
    from acne.decode import to_boxes
    from common import metrics
    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    model = ev.load_model(str(ckpt), device)
    thr = ev.best_threshold(ev.raw_predictions(model, "val", device))   # each model gets its own threshold, never from the test people
    preds = ev.raw_predictions(model, "test", device)
    matches = []
    for p in preds:
        gt = np.array(p["rec"]["lesions"], np.float32).reshape(-1, 3)
        matches.append(metrics.match_detections(to_boxes(p["cx"], p["cy"], p["r"]), p["s"], to_boxes(gt[:, 0], gt[:, 1], gt[:, 2]), 0.3))
    return matches, ev.score(preds, thr), [p["rec"] for p in preds]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dataset", type=Path, default=ROOT / ".dataset")
    ap.add_argument("--data", type=Path, default=ML / "data_bd")
    ap.add_argument("--init", type=Path, default=ML / "runs" / "acne" / "best.pt", help="starting weights; never a Bangladeshi model, so withdrawn photos drop out for good")
    ap.add_argument("--out", type=Path, default=ML / "runs" / "acne_bd")
    ap.add_argument("--models", type=Path, default=ROOT / "services" / "vision" / "models")
    ap.add_argument("--epochs", type=int, default=15)
    ap.add_argument("--install", action="store_true")
    ap.add_argument("--trial", action="store_true", help="run every step on too little data, a few batches only; never installs")
    ap.add_argument("--demo", action="store_true", help="use the drawn demo faces; result goes to src/content/demo-training.json for /bn/label")
    a = ap.parse_args()
    name = "export-demo.json" if a.demo else "export.json"
    if a.demo:
        a.dataset, a.data, a.out, a.install = ROOT / ".demo-data" / "dataset", ML / "data_bd_demo", ML / "runs" / "acne_bd_demo", False
    if not (a.dataset / name).exists():
        raise SystemExit("no export yet: open /bn/label and press export")
    if not a.init.exists():
        raise SystemExit(f"no starting model at {a.init}: train it first (ml/README.md)")
    installed = a.out / "installed.pt"
    current = installed if installed.exists() else a.init   # the model to beat
    recs = convert(a.dataset, a.data, name)
    missing = gaps(recs)
    if missing:
        print("not enough data:", *missing, sep="\n  ")
        if not a.trial:
            raise SystemExit("Collect and label more people first. A model judged on a handful of faces says nothing.")

    os.environ["ACNE_DATA"] = str(a.data.resolve())   # read when acne.data is imported, here and in the training process
    cmd = [sys.executable, "-m", "acne.train", "--init", str(a.init), "--lr", "1e-4", "--epochs", "1" if a.trial else str(a.epochs), "--out", str(a.out)]
    subprocess.run(cmd + (["--smoke", "--workers", "0"] if a.trial else []), check=True, cwd=ML)

    old, old_m, test = evaluate(current)
    new, new_m, _ = evaluate(a.out / "best.pt")
    v = judge(old, new, [r["person"] for r in test], [r["fitzpatrick"] for r in test], old_m["count_mae"], new_m["count_mae"])
    n = len({r["person"] for r in recs})
    report = {**v, "people": n, "test_people": len({r["person"] for r in test}), "test_metrics": new_m}
    (a.out / "comparison.json").write_text(json.dumps(report, indent=2))
    print(json.dumps(v, indent=2))
    if a.demo:
        out = {k: report[k] for k in ("old_ap", "new_ap", "new_wins", "old_count_mae", "new_count_mae", "per_tone", "better", "people", "test_people")}
        (ROOT / "src" / "content" / "demo-training.json").write_text(json.dumps({**out, "epochs": a.epochs}, indent=2) + "\n")
        return print("demo run on drawn faces: shows that the process works, not how good a model for real skin would be")
    if a.trial:
        return print("trial run: every step works; the numbers mean nothing")
    if not v["better"]:
        return print("The new model is NOT clearly better. The current one stays.")
    if not a.install:
        return print("The new model is better. Run again with --install (it trains again) to use it.")
    metrics = a.out / "test_metrics.json"
    metrics.write_text(json.dumps(new_m))
    staged = a.out / "export"
    subprocess.run([sys.executable, "-m", "acne.export_onnx", "--ckpt", str(a.out / "best.pt"), "--thr", str(new_m["thr"]), "--metrics", str(metrics), "--out", str(staged),
                    "--version", f"acne-centernet-r18-bd-{date.today():%Y%m%d}", "--trained-on", f"ACNE04 + Acne04-v2, then {n} consenting people in Bangladesh (SkinMap)",
                    "--license", "non-commercial (starting weights trained on ACNE04)"], check=True, cwd=ML)
    for ext in ("onnx", "json"):   # only after the export has succeeded
        cur = a.models / f"acne.{ext}"
        if cur.exists():
            shutil.copy2(cur, a.models / f"acne.previous.{ext}")
        shutil.copy2(staged / f"acne.{ext}", cur)
    shutil.copy2(a.out / "best.pt", installed)
    print(f"installed in {a.models}. Restart the vision service.")


if __name__ == "__main__":
    main()
