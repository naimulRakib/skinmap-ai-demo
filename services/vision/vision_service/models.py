"""Learned-model loading. ONNX files live in services/vision/models/ (git-ignored; see models/README.md)."""
from __future__ import annotations

import json
import logging
import os
from dataclasses import dataclass
from pathlib import Path

log = logging.getLogger("vision")

MODEL_DIR = Path(os.environ.get("VISION_MODEL_DIR", Path(__file__).resolve().parents[1] / "models"))


@dataclass
class LoadedModel:
    session: object          # onnxruntime.InferenceSession
    meta: dict               # <name>.json next to the .onnx: version, threshold, face width, ...

    @property
    def version(self) -> str:
        return str(self.meta.get("version", "unknown"))


class Models:
    """Lazy, failure-tolerant model registry: a missing or broken model simply disables that feature."""

    def __init__(self, model_dir: Path | None = None):
        self.dir = model_dir or MODEL_DIR
        self._cache: dict[str, LoadedModel | None] = {}

    def _load(self, name: str) -> LoadedModel | None:
        if name in self._cache:
            return self._cache[name]
        loaded: LoadedModel | None = None
        path = self.dir / f"{name}.onnx"
        if path.exists():
            try:
                import onnxruntime as ort

                so = ort.SessionOptions()
                so.intra_op_num_threads = max(1, (os.cpu_count() or 4) - 1)
                if os.environ.get("VISION_LEAN") == "true":  # small cloud host: slower, but gives memory back after each photo
                    so.intra_op_num_threads, so.enable_cpu_mem_arena, so.enable_mem_pattern = 1, False, False
                meta_path = path.with_suffix(".json")
                meta = json.loads(meta_path.read_text()) if meta_path.exists() else {}
                loaded = LoadedModel(ort.InferenceSession(str(path), so, providers=["CPUExecutionProvider"]), meta)
                log.info("loaded %s (%s)", name, loaded.version)
            except Exception:  # noqa: BLE001 - a broken model must not take the service down
                log.exception("could not load %s", path)
        self._cache[name] = loaded
        return loaded

    def acne(self) -> LoadedModel | None:
        return self._load("acne")

    def wrinkle(self) -> LoadedModel | None:
        return self._load("wrinkle")

    def status(self) -> dict:
        a, w = self.acne(), self.wrinkle()
        return {"acne": a is not None, "wrinkle": w is not None,
                "versions": {k: m.version for k, m in (("acne", a), ("wrinkle", w)) if m},
                "experimental": ["wrinkle"] if w else []}
