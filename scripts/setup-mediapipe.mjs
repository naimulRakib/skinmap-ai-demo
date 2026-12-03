// Self-hosts MediaPipe assets so the scan page works offline (demo-safe):
//   node_modules/@mediapipe/tasks-vision/wasm -> public/mediapipe/wasm
//   face_landmarker.task (downloaded once)    -> public/models/face_landmarker.task
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const wasmSrc = new URL("node_modules/@mediapipe/tasks-vision/wasm", root);
const wasmDst = new URL("public/mediapipe/wasm", root);
const modelDst = new URL("public/models/face_landmarker.task", root);
const MODEL_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

if (existsSync(wasmSrc)) {
  mkdirSync(wasmDst, { recursive: true });
  cpSync(wasmSrc, wasmDst, { recursive: true });
} else {
  console.warn("[setup:vision] @mediapipe/tasks-vision not installed; run npm install");
}

if (!existsSync(modelDst)) {
  try {
    mkdirSync(new URL("public/models/", root), { recursive: true });
    const res = await fetch(MODEL_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    writeFileSync(modelDst, Buffer.from(await res.arrayBuffer()));
    console.log("[setup:vision] downloaded face_landmarker.task");
  } catch (e) {
    console.warn(`[setup:vision] could not download the face model (${e.message}). Scan page will show an error until it exists at public/models/face_landmarker.task`);
  }
}
