"""Export a trained AcneNet to ONNX for services/vision, with a JSON sidecar (version, threshold, face width, metrics).

    python -m acne.export_onnx --ckpt runs/acne/best.pt --metrics runs/acne/test_metrics.json
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch

from acne.eval import load_model
from acne.model import AcneNet

OUT = Path(__file__).resolve().parents[2] / "services" / "vision" / "models"
ACNE04 = "ACNE04 (Wu et al. ICCV 2019) + Acne04-v2 labels (Gazeau et al. MICCAI 2024), fold 0"


class Wrapper(torch.nn.Module):
    def __init__(self, m: AcneNet):
        super().__init__()
        self.m = m

    def forward(self, image):                     # `image`: ImageNet-normalised [B,3,H,W], H and W multiples of 32
        heat, size, off = self.m(image)
        return heat, size, off


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--thr", type=float, required=True, help="score threshold chosen on the validation split")
    ap.add_argument("--metrics", default=None, help="test-metrics JSON to embed in the sidecar")
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--version", default="acne-centernet-r18-v1")
    ap.add_argument("--trained-on", default=ACNE04)
    ap.add_argument("--license", default="non-commercial (ACNE04: free for academic use)")
    a = ap.parse_args()
    out = Path(a.out)
    out.mkdir(parents=True, exist_ok=True)

    model = Wrapper(load_model(a.ckpt, torch.device("cpu"))).eval()
    path = out / "acne.onnx"
    torch.onnx.export(model, torch.randn(1, 3, 640, 576), str(path), input_names=["image"], output_names=["heat", "size", "offset"],
                      opset_version=17, dynamic_axes={"image": {2: "h", 3: "w"}, "heat": {2: "h4", 3: "w4"}, "size": {2: "h4", 3: "w4"}, "offset": {2: "h4", 3: "w4"}},
                      dynamo=False)

    x = torch.randn(1, 3, 832, 704)               # a size the graph was not traced with
    sess = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    with torch.inference_mode():
        ref = [t.numpy() for t in model(x)]
    got = sess.run(None, {"image": x.numpy()})
    diff = max(float(np.abs(r - g).max()) for r, g in zip(ref, got))
    print(f"max |torch - onnx| = {diff:.2e}")
    assert diff < 1e-3, "ONNX output differs from PyTorch"

    meta = {"version": a.version, "experimental": False, "stride": 4, "faceWidth": 486.0, "faceHeight": 745.4, "threshold": a.thr,
            "trained_on": a.trained_on,
            "license": a.license,
            "classes": "single class 'acne' (the data has no lesion-type labels)"}
    if a.metrics:
        meta["test_metrics"] = json.loads(Path(a.metrics).read_text())
    (out / "acne.json").write_text(json.dumps(meta, indent=2))
    print("wrote", path, f"{path.stat().st_size / 1e6:.0f} MB")


if __name__ == "__main__":
    main()
