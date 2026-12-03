from __future__ import annotations

import json

from fastapi import FastAPI, File, Form, HTTPException, UploadFile

from . import pipeline
from .models import Models

app = FastAPI(title="SkinMap vision service", version="0.2.0")
MODELS = Models()
MAX_BYTES = 6 * 1024 * 1024


@app.get("/health")
def health():
    # report what is actually loaded: a missing model file means that feature is simply absent from results
    st = MODELS.status()
    return {"status": "ok", "version": "0.2.0", "models": {"acne": st["acne"], "wrinkle": st["wrinkle"]},
            "versions": st["versions"], "experimental": st["experimental"]}


@app.post("/analyze")
async def analyze(image: UploadFile = File(...), landmarks: str = Form(...)):
    data = await image.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "image too large")
    try:
        pts = json.loads(landmarks)
        return pipeline.analyze(pipeline.decode_image(data), pts, MODELS)
    except (json.JSONDecodeError, TypeError) as e:
        raise HTTPException(422, f"bad landmarks: {e}")
    except pipeline.AnalysisError as e:
        raise HTTPException(422, str(e))
