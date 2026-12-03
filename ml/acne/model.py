"""AcneNet: CenterNet-style lesion detector. ResNet-18 + FPN-style decoder -> stride-4 heads:
heatmap of lesion centres, log-radius (in output cells), sub-cell centre offset. Conv-only (exports cleanly to ONNX);
peak extraction happens outside the network (acne.decode)."""
from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F
import torchvision

STRIDE = 4
MEAN = (0.485, 0.456, 0.406)
STD = (0.229, 0.224, 0.225)
RESNET18_URL = "https://huggingface.co/timm/resnet18.tv_in1k/resolve/main/model.safetensors"  # torchvision weights, tensors-only


def _load_backbone_weights(resnet: nn.Module, path: str) -> None:
    from safetensors.torch import load_file

    resnet.load_state_dict(load_file(path), strict=True)


class AcneNet(nn.Module):
    def __init__(self, backbone_weights: str | None = None, ch: int = 96):
        super().__init__()
        r = torchvision.models.resnet18(weights=None)
        if backbone_weights:
            _load_backbone_weights(r, backbone_weights)
        self.stem = nn.Sequential(r.conv1, r.bn1, r.relu, r.maxpool)   # stride 4 after the max-pool
        self.l1, self.l2, self.l3, self.l4 = r.layer1, r.layer2, r.layer3, r.layer4   # strides 4, 8, 16, 32
        self.lat = nn.ModuleList([nn.Conv2d(c, ch, 1) for c in (64, 128, 256, 512)])
        self.fuse = nn.Sequential(nn.Conv2d(ch, ch, 3, padding=1), nn.BatchNorm2d(ch), nn.ReLU(inplace=True))

        def head(cout: int) -> nn.Sequential:
            return nn.Sequential(nn.Conv2d(ch, ch, 3, padding=1), nn.ReLU(inplace=True), nn.Conv2d(ch, cout, 1))

        self.heat, self.size, self.offset = head(1), head(1), head(2)
        nn.init.constant_(self.heat[-1].bias, -2.19)   # sigmoid(-2.19) ~ 0.1: standard focal-loss prior

    def forward(self, x: torch.Tensor):
        c1 = self.l1(self.stem(x))
        c2 = self.l2(c1)
        c3 = self.l3(c2)
        c4 = self.l4(c3)
        p = self.lat[3](c4)
        for lat, c in ((self.lat[2], c3), (self.lat[1], c2), (self.lat[0], c1)):
            p = lat(c) + F.interpolate(p, size=c.shape[-2:], mode="bilinear", align_corners=False)
        f = self.fuse(p)
        return self.heat(f), self.size(f), self.offset(f)


def normalise(rgb_uint8: torch.Tensor) -> torch.Tensor:
    """[B,3,H,W] uint8/float 0..255 -> ImageNet-normalised float."""
    m = torch.tensor(MEAN, device=rgb_uint8.device).view(1, 3, 1, 1) * 255.0
    s = torch.tensor(STD, device=rgb_uint8.device).view(1, 3, 1, 1) * 255.0
    return (rgb_uint8.float() - m) / s
