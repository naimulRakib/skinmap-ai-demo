# vision: face-skin analysis service

Receives a cropped face photo + the 478 MediaPipe landmarks (computed in the browser) and returns per-region VISIBLE indicators:
redness (mean CIELAB a*), dark spots, shine, texture, plus an ITA°-based skin-tone estimate and image-quality flags.
The result matches `src/contracts/vision.ts` (JSON Schema: `packages/contracts/schemas/vision-result.schema.json`).

```bash
cd services/vision
python3 -m venv .venv && .venv/bin/pip install -e '.[dev]'
.venv/bin/uvicorn vision_service.app:app --port 8000     # the Next app proxies to it (VISION_SERVICE_URL)
.venv/bin/pytest
```

- Regions come from `packages/contracts/face-regions.json`; quality thresholds from `packages/contracts/scan-quality.json` (shared with the browser).
- **Not implemented yet:** acne detection and wrinkle segmentation. `/health` reports `models: {acne:false, wrinkle:false}` and those fields are *absent* from results (never faked).
- **Limits:** colour features depend on lighting (no colour-card calibration yet), so ITA and redness are estimates. Camera output never includes pH, hydration or sebum: those come only from the probe.
- **Privacy:** photos are processed in memory and never written to disk. Keep this service on localhost or your own network.
- Fixtures in `tests/fixtures/` are the MediaPipe sample portrait (Apache-2.0) and its landmarks.
