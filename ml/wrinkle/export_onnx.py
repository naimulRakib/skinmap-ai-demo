"""Export the FFHQ-Wrinkle U-Net to ONNX for services/vision (dynamic H/W, multiples of 16).

The exported graph outputs a single channel, logit(wrinkle) - logit(background), so `score > 0` equals the authors' argmax.
Weights licence: released with the FFHQ-Wrinkle dataset (CC BY-NC-SA 4.0 data; the weights' own terms are not stated).
Non-commercial use only.

    python -m wrinkle.export_onnx --ckpt .../stage2_unet.pth
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
import torch.nn as nn

from wrinkle.eval_ffhq import load_unet

OUT = Path(__file__).resolve().parents[2] / "services" / "vision" / "models"


class ScoreHead(nn.Module):
    def __init__(self, unet: nn.Module):
        super().__init__()
        self.unet = unet

    def forward(self, x):
        lg = self.unet(x)
        return lg[:, 1:2] - lg[:, 0:1]


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--out", default=str(OUT))
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    model = ScoreHead(load_unet(a.ckpt, torch.device("cpu"))).eval()
    dummy = torch.randn(1, 4, 640, 576)
    path = out / "wrinkle.onnx"
    torch.onnx.export(model, dummy, str(path), input_names=["input"], output_names=["score"], opset_version=17,
                      dynamic_axes={"input": {2: "h", 3: "w"}, "score": {2: "h", 3: "w"}}, dynamo=False)

    # the ONNX graph must agree with PyTorch on a size it was NOT traced with
    x = torch.randn(1, 4, 704, 640)
    sess = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    with torch.inference_mode():
        ref = model(x).numpy()
    got = sess.run(None, {"input": x.numpy()})[0]
    diff = float(np.abs(ref - got).max())
    print(f"max |torch - onnx| = {diff:.2e} (output range {ref.min():.1f}..{ref.max():.1f})")
    assert diff < 1e-2, "ONNX output differs from PyTorch"

    (out / "wrinkle.json").write_text(json.dumps({
        "version": "ffhq-wrinkle-unet-stage2",
        "experimental": True,
        "faceWidth": 557.0,
        "source": "labhai/ffhq-wrinkle-dataset (Moon, Chung, Jang, ICPR 2024)",
        "license": "non-commercial",
        "note": "released checkpoint; published scores could not be reproduced on the available test subset",
    }, indent=2))
    print("wrote", path, f"{path.stat().st_size / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
