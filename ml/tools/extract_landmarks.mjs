// Runs MediaPipe Face Landmarker (the same model the scan page uses) over a folder of images, in headless Chromium.
//   node ml/tools/extract_landmarks.mjs <imagesDir> <out.json> [limit]
// Output: { "<file>": { w, h, points: [[x, y] x478] (normalised) } | null }   (null = no face found)
import http from "node:http";
import { readFileSync, readdirSync, writeFileSync, statSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const [imagesDir, outFile, limitArg] = process.argv.slice(2);
if (!imagesDir || !outFile) { console.error("usage: extract_landmarks.mjs <imagesDir> <out.json> [limit]"); process.exit(1); }
const root = path.resolve(new URL("../../", import.meta.url).pathname);
const files = readdirSync(imagesDir).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort().slice(0, limitArg ? +limitArg : undefined);

const assets = {
  "/vision_bundle.mjs": [path.join(root, "node_modules/@mediapipe/tasks-vision/vision_bundle.mjs"), "text/javascript"],
  "/face_landmarker.task": [path.join(root, "public/models/face_landmarker.task"), "application/octet-stream"],
};
const types = { ".wasm": "application/wasm", ".js": "text/javascript", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };
const page = `<!doctype html><meta charset=utf-8><script type="module">
import { FaceLandmarker, FilesetResolver } from "/vision_bundle.mjs";
const fs = await FilesetResolver.forVisionTasks("/wasm");
const lm = await FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: "/face_landmarker.task", delegate: "CPU" }, runningMode: "IMAGE", numFaces: 1 });
window.__detect = async (url) => {
  const img = new Image(); img.src = url; await img.decode();
  const r = lm.detect(img);
  const p = r.faceLandmarks[0];
  return p ? { w: img.naturalWidth, h: img.naturalHeight, points: p.map((q) => [+q.x.toFixed(5), +q.y.toFixed(5)]) } : null;
};
window.__ready = true;
</script>`;

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  try {
    if (u === "/") { res.writeHead(200, { "content-type": "text/html" }); return res.end(page); }
    let file, type;
    if (assets[u]) [file, type] = assets[u];
    else if (u.startsWith("/wasm/")) { file = path.join(root, "public/mediapipe", u); type = types[path.extname(u)] ?? "application/octet-stream"; }
    else if (u.startsWith("/img/")) { file = path.join(imagesDir, u.slice(5)); type = types[path.extname(u).toLowerCase()]; if (!statSync(file).isFile()) throw 0; }
    else throw 0;
    res.writeHead(200, { "content-type": type }); res.end(readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
}).listen(0, "127.0.0.1");
await new Promise((r) => server.once("listening", r));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch();
const pg = await browser.newPage();
pg.on("pageerror", (e) => console.error("pageerror", e.message));
await pg.goto(base + "/");
await pg.waitForFunction(() => window.__ready, null, { timeout: 120000 });
const out = {};
let found = 0;
for (const [i, f] of files.entries()) {
  out[f] = await pg.evaluate((u) => window.__detect(u), `${base}/img/${encodeURIComponent(f)}`);
  if (out[f]) found++;
  if ((i + 1) % 25 === 0) console.log(`${i + 1}/${files.length}`);
}
writeFileSync(outFile, JSON.stringify(out));
console.log(`faces found in ${found}/${files.length} images -> ${outFile}`);
await browser.close(); server.close();
