"""Train AcneNet on ACNE04 + Acne04-v2 labels.   python -m acne.train --epochs 30"""
from __future__ import annotations

import argparse
import json
import math
import time
import urllib.request
from pathlib import Path

import torch
import torch.nn.functional as F
from torch.utils.data import DataLoader

from acne import eval as ev
from acne.data import AcneDataset
from acne.model import RESNET18_URL, AcneNet, normalise

ROOT = Path(__file__).resolve().parents[1]


def focal_loss(logits: torch.Tensor, gt: torch.Tensor) -> torch.Tensor:
    """CenterNet penalty-reduced focal loss."""
    p = torch.sigmoid(logits).clamp(1e-4, 1 - 1e-4)
    pos = gt.eq(1).float()
    pos_loss = -(torch.log(p) * (1 - p) ** 2 * pos).sum()
    neg_loss = -(torch.log(1 - p) * p**2 * (1 - gt) ** 4 * (1 - pos)).sum()
    return (pos_loss + neg_loss) / pos.sum().clamp(min=1)


def reg_loss(pred: torch.Tensor, target: torch.Tensor, mask: torch.Tensor) -> torch.Tensor:
    m = mask.unsqueeze(1)
    return (F.l1_loss(pred * m, target * m, reduction="sum")) / (m.sum() * pred.shape[1]).clamp(min=1)


def ensure_backbone() -> str:
    p = ROOT / "data" / "weights" / "resnet18_tv_in1k.safetensors"
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        print("downloading ImageNet ResNet-18 weights (safetensors)...")
        urllib.request.urlretrieve(RESNET18_URL, p)
    return str(p)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--bs", type=int, default=8)
    ap.add_argument("--lr", type=float, default=6e-4)
    ap.add_argument("--crop", type=int, default=768)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--out", default=str(ROOT / "runs" / "acne"))
    ap.add_argument("--smoke", action="store_true", help="a few steps, to check the loop")
    ap.add_argument("--init", default=None, help="fine-tune: start from this checkpoint (e.g. runs/acne/best.pt)")
    ap.add_argument("--resume", action="store_true", help="continue from <out>/state.pt (saved after every epoch)")
    a = ap.parse_args()

    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    torch.manual_seed(0)
    if a.init:
        model = AcneNet()
        model.load_state_dict(torch.load(a.init, map_location="cpu", weights_only=True))   # tensors only
        model = model.to(device)
    else:
        model = AcneNet(ensure_backbone()).to(device)
    train = AcneDataset("train", train=True, crop=a.crop)
    a.bs = min(a.bs, max(1, len(train)))   # small sets: drop_last must not leave zero batches
    loader = DataLoader(train, batch_size=a.bs, shuffle=True, num_workers=a.workers, drop_last=True, persistent_workers=a.workers > 0)
    steps_per_epoch = 3 if a.smoke else len(loader)
    total = a.epochs * steps_per_epoch
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    warm = steps_per_epoch  # one epoch of linear warm-up, then cosine

    def lr_at(s: int) -> float:
        return a.lr * (s + 1) / warm if s < warm else 0.5 * a.lr * (1 + math.cos(math.pi * (s - warm) / max(1, total - warm)))

    best, step, start_epoch, t0 = -1.0, 0, 0, time.time()
    state_path = out / "state.pt"
    if a.resume and state_path.exists():
        # our own file, but load it the safe way anyway: tensors, numbers and plain containers only
        st = torch.load(state_path, map_location="cpu", weights_only=True)
        model.load_state_dict(st["model"])
        opt.load_state_dict(st["opt"])
        best, step, start_epoch = float(st["best"]), int(st["step"]), int(st["epoch"])
        print(f"resumed after epoch {start_epoch} (best val AP@0.3 {best:.4f})", flush=True)
    log = (out / "log.jsonl").open("a")
    for epoch in range(start_epoch, a.epochs):
        model.train()
        run = {"loss": 0.0, "heat": 0.0, "size": 0.0, "off": 0.0}
        n = 0
        for bi, (img, heat_t, reg_t, mask, _) in enumerate(loader):
            if a.smoke and bi >= 3:
                break
            for g in opt.param_groups:
                g["lr"] = lr_at(step)
            img, heat_t, reg_t, mask = (t.to(device) for t in (img, heat_t, reg_t, mask))
            heat, size, off = model(normalise(img))
            lh = focal_loss(heat, heat_t)
            ls = reg_loss(size, reg_t[:, :1], mask)
            lo = reg_loss(off, reg_t[:, 1:], mask)
            loss = lh + 0.5 * ls + 1.0 * lo
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(model.parameters(), 10.0)
            opt.step()
            step += 1; n += 1
            for k, v in (("loss", loss), ("heat", lh), ("size", ls), ("off", lo)):
                run[k] += float(v.detach())
        rec = {"epoch": epoch + 1, **{k: round(v / max(n, 1), 4) for k, v in run.items()}, "lr": round(lr_at(step - 1), 6), "min": round((time.time() - t0) / 60, 1)}
        if (epoch + 1) % 3 == 0 or epoch + 1 == a.epochs:
            preds = ev.raw_predictions(model, "val", device, limit=12 if a.smoke else None)
            thr = ev.best_threshold(preds)
            m = ev.score(preds, thr)
            rec.update({"val_thr": thr, "val_ap50": m["ap@0.5"], "val_ap30": m["ap@0.3"], "val_f1_30": m["f1@0.3"], "val_count_mae": m["count_mae"]})
            if m["ap@0.3"] > best:
                best = m["ap@0.3"]
                torch.save(model.state_dict(), out / "best.pt")
        torch.save(model.state_dict(), out / "last.pt")
        # everything needed to continue exactly where we left off (a sleeping laptop kills long runs)
        tmp = out / "state.pt.tmp"
        torch.save({"model": model.state_dict(), "opt": opt.state_dict(), "epoch": epoch + 1, "step": step, "best": best}, tmp)
        tmp.replace(state_path)
        print(json.dumps(rec), flush=True)
        log.write(json.dumps(rec) + "\n"); log.flush()
    print("best val AP@0.3:", best)


if __name__ == "__main__":
    main()
