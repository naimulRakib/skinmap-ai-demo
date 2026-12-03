# ONNX models (not committed)

`acne.onnx` + `acne.json`, `wrinkle.onnx` + `wrinkle.json` are produced by `ml/` (see `ml/README.md`):

```bash
cd ml && python -m acne.export_onnx ...        # -> services/vision/models/acne.{onnx,json}
cd ml && python -m wrinkle.export_onnx ...     # -> services/vision/models/wrinkle.{onnx,json}
```

Without them the service still runs: results simply have no `acneLesions` / `wrinkleDensity`, and `/health` reports
`models: {acne: false, wrinkle: false}`. Override the folder with `VISION_MODEL_DIR`.
