/** Pictures of the running app for the front page. Start the demo first (PORT=3100 npm run demo), then: npm run deck:shots */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const BASE = process.env.BASE ?? "http://localhost:3100", OUT = "public/landing";
mkdirSync(OUT, { recursive: true });
const save = (png: Buffer, id: string, w: number, h: number) => sharp(png).resize(w, h, { fit: "cover", position: "top" }).webp({ quality: 82 }).toFile(`${OUT}/${id}.webp`);
const off = 10 - new Date().getUTCHours(), MORNING = `Etc/GMT${off > 0 ? "-" : "+"}${Math.abs(off)}`; // about ten in the morning on the phone

const b = await chromium.launch({ channel: "chromium", args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${path.resolve("pitch/face.mjpeg")}`] });
const phone = await b.newContext({ viewport: { width: 384, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "bn-BD", timezoneId: MORNING, permissions: ["camera", "notifications"] }), p = await phone.newPage();
await p.goto(`${BASE}/bn`);
await p.getByRole("button", { name: "অ্যাপ খুলুন" }).first().click();
await p.waitForURL(/\/scan$/);
await p.waitForTimeout(7000); // the first run loads the face model; the second shows the face being measured
await p.goto(`${BASE}/bn/scan`);
const shots: Buffer[] = [];
while (!(await p.getByText("স্ক্যান ফলাফল").isVisible().catch(() => false)) && shots.length < 40) { shots.push(await p.screenshot()); await p.waitForTimeout(150); }
await save(shots.at(-3) ?? shots[0], "scan", 480, 1000);
await p.goto(`${BASE}/bn/decision`); await p.waitForTimeout(1500);
await save(await p.screenshot(), "decision", 480, 1000);
await p.goto(`${BASE}/bn/agent`); await p.locator("[data-task]").first().waitFor(); await p.waitForTimeout(1200);
await save(await p.screenshot(), "agent", 480, 1000);
const desk = await (await b.newContext({ viewport: { width: 1300, height: 780 }, deviceScaleFactor: 1.5, locale: "bn-BD" })).newPage();
await desk.goto(`${BASE}/bn/doctor`); await desk.getByRole("button", { name: "ডেমো ডাক্তার হিসেবে ঢুকুন" }).click();
await desk.locator("tbody tr").first().waitFor(); await desk.waitForTimeout(800);
await save(await desk.screenshot(), "doctor", 1200, 720);
await b.close();
