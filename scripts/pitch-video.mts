/**
 * Films the 3-minute pitch: every line of pitch/pitch.json becomes a caption, every "shot" a scene of the running app.
 *   PORT=3100 npm run demo            (in another terminal, after npm run demo:reset)
 *   npm run pitch                     → pitch/skinmap-pitch.mp4, .srt and PITCH.md
 *   npm run pitch -- scan,doctor      films only those shots again, keeps the others
 * The camera is a drawn face (PITCH_FACE, an .mjpeg), so no real person is in the film.
 */
import { chromium, type BrowserContext, type Page } from "@playwright/test";
import { execFile } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile), BASE = process.env.PITCH_URL ?? "http://localhost:3100", TOTAL = 180, W = 1920, H = 930, BAND = 150;
const FACE = process.env.PITCH_FACE ?? "pitch/face.mjpeg", TMP = path.resolve("pitch/.takes");
mkdirSync(TMP, { recursive: true });
interface Shot { shot: string; part: string; do: string; say: string[] }
const shots = JSON.parse(readFileSync("pitch/pitch.json", "utf8")) as Shot[];
const only = process.argv[2]?.split(",");
const bn = (x: string | number) => String(x).replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[+d]);

// a line gets time for its words plus a breath; together exactly three minutes, on whole frames
const weight = (s: string) => s.split(/\s+/).length + 2.5;
const unit = TOTAL / shots.flatMap((s) => s.say).reduce((a, s) => a + weight(s), 0);
let clock = 0;
const frame = (t: number) => Math.round(t * 30) / 30;
const plan = shots.map((s) => {
  const start = frame(clock), cues = s.say.map((text) => { const from = frame(clock); clock += weight(text) * unit; return { text, from, to: frame(clock) }; });
  return { ...s, start, end: frame(clock), cues };
});
type Plan = (typeof plan)[number];

/* ── filming ── */
async function film(page: Page, s: Plan, act: (at: (sec: number) => Promise<void>) => Promise<void>) {
  const cdp = await page.context().newCDPSession(page), frames: { t: number; data: string }[] = [], dur = s.end - s.start;
  cdp.on("Page.screencastFrame", (f) => { frames.push({ t: f.metadata.timestamp!, data: f.data }); void cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => null); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1920 });
  while (!frames.length) await page.waitForTimeout(10);
  const t0 = Date.now(), at = async (sec: number) => { const ms = t0 + sec * 1000 - Date.now(); if (ms > 0) await page.waitForTimeout(ms); };
  await act(at).catch((e) => console.log(`! ${s.shot}: ${String(e).split("\n")[0]}`));
  await at(dur + 0.1);
  await cdp.send("Page.stopScreencast");
  const dir = `${TMP}/${s.shot}`; rmSync(dir, { recursive: true, force: true }); mkdirSync(dir);
  const first = frames[0].t; let list = "";
  frames.forEach((f, i) => { writeFileSync(`${dir}/${i}.jpg`, Buffer.from(f.data, "base64")); const until = frames[i + 1]?.t ?? first + dur + 1; list += `file '${dir}/${i}.jpg'\nduration ${Math.max(0.001, until - f.t).toFixed(4)}\n`; });
  writeFileSync(`${dir}/list.txt`, `${list}file '${dir}/${frames.length - 1}.jpg'\n`);
  console.log(`${s.shot.padEnd(13)} ${dur.toFixed(1)} s, ${frames.length} frames`);
}
const cursor = () => { // the film needs to show where the presenter points
  addEventListener("DOMContentLoaded", () => {
    const el = document.createElement("div");
    el.innerHTML = '<svg width="30" height="38" viewBox="0 0 24 30"><path d="M2 2v21l5.6-5 4 9 4-1.8-4-8.8H19z" fill="#17202e" stroke="#fff" stroke-width="1.6"/></svg>';
    el.style.cssText = "position:fixed;left:-60px;top:0;z-index:2147483647;pointer-events:none;transition:left .5s cubic-bezier(.3,.7,.2,1),top .5s cubic-bezier(.3,.7,.2,1)";
    document.documentElement.append(el);
    addEventListener("mousemove", (e) => { el.style.left = `${e.clientX - 2}px`; el.style.top = `${e.clientY - 2}px`; }, true);
  });
};
const point = async (page: Page, sel: ReturnType<Page["locator"]>, click = true) => {
  const b = await sel.boundingBox(); if (!b) throw new Error("nothing to point at");
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(520);
  if (click) await sel.click();
};
const glide = (page: Page, sel: string, offset = 0, ms = 1100) => page.evaluate(([sel, offset, ms]) => new Promise<void>((done) => {
  document.documentElement.style.scrollBehavior = "auto"; document.documentElement.style.scrollSnapType = "none";
  let box: Element | null = document.querySelector(sel as string); const el = box!;
  while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  const root = box ?? document.scrollingElement!, from = root.scrollTop, top = box ? box.getBoundingClientRect().top : 0, to = from + el.getBoundingClientRect().top - top - (offset as number), t0 = performance.now();
  const step = () => { const k = Math.min(1, (performance.now() - t0) / (ms as number)), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; root.scrollTop = from + (to - from) * e; if (k < 1) requestAnimationFrame(step); else done(); };
  step();
}), [sel, offset, ms] as const);

const GPU = ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"];
const SCREEN = { viewport: { width: W / 1.25, height: H / 1.25 }, deviceScaleFactor: 1.25 }; // larger letters than at full size
const wants = (...ids: string[]) => plan.filter((s) => ids.includes(s.shot) && (!only || only.includes(s.shot)));
const say2 = (s: Plan) => (s.cues[1]?.from ?? s.start) - s.start;
const wide = async (c?: BrowserContext) => { const b = c ? null : await chromium.launch({ channel: "chromium", args: GPU }); const ctx = c ?? (await b!.newContext({ ...SCREEN, locale: "bn-BD" })); await ctx.addInitScript(cursor); return { page: await ctx.newPage(), close: async () => { await b?.close(); } }; };

async function filmPage() {
  const list = wants("hero", "problem", "trial", "funding", "business", "market", "safety", "end"); if (!list.length) return;
  const { page, close } = await wide();
  for (const s of list) {
    await page.goto(`${BASE}/bn`, { waitUntil: "networkidle" });
    const [ai, world] = [page.locator(".lp-pick button").nth(0), page.locator(".lp-pick button").nth(1)];
    const jump = (sel: string) => glide(page, sel, 0, 1);
    if (s.shot === "hero") { await world.click(); await film(page, s, async (at) => { await at(say2(s) + 0.4); await point(page, world); await at(say2(s) + 4); await point(page, ai); }); }
    if (s.shot === "problem") await film(page, s, async (at) => { await at(0.2); await glide(page, "#problem", 0); await at(3); await point(page, page.locator(".lp-key").nth(1), false); await at(say2(s)); await point(page, page.locator(".lp-facts dt").nth(2), false); });
    // the slide before, one press, then the point being made
    const turn = async (from: string, to: string, then: (at: (t: number) => Promise<void>) => Promise<void>) => { await jump(from); await film(page, s, async (at) => { await at(0.1); await glide(page, to, 0, 700); await then(at); }); };
    if (s.shot === "trial") { await jump("#phase1"); await film(page, s, async (at) => { await at(3); await point(page, page.locator("#phase1 .lp-stages li").nth(1), false); await at(6); await point(page, page.locator("#phase1 .lp-next h3"), false); }); }
    if (s.shot === "funding") await turn("#phase1", "#funding", async (at) => { await at(1.6); await point(page, page.locator("#funding .lp-sum"), false); await at(3.6); await point(page, page.locator(".lp-grants dt").first(), false); });
    if (s.shot === "business") { await page.getByRole("slider").fill("0"); await turn("#funding", "#business", async (at) => {
      await at(2.4); await point(page, page.locator(".streams dt").nth(1), false);
      await at(say2(s)); await point(page, page.locator("#business .lp-strong"), false);
      await at(say2(s) + 1.6); await point(page, page.getByRole("slider"), false);
      const b = (await page.getByRole("slider").boundingBox())!;
      for (let u = 1; u <= 20; u++) { await page.getByRole("slider").fill(String(u * 50)); await page.mouse.move(b.x + 8 + (b.width - 16) * u * 50 / 5000, b.y + b.height / 2); await page.waitForTimeout(60); }
    }); }
    if (s.shot === "market") await turn("#business", "#scale", async (at) => { for (const i of [0, 2, 3]) { await at(1 + (i ? i - 1 : 0) * 1.2); await point(page, page.locator(".lp-road h3").nth(i), false); } });
    if (s.shot === "safety") await turn("#scale", "#safety", async (at) => { await at(3.4); await point(page, page.locator("#safety h3").nth(4), false); });
    if (s.shot === "end") await turn("#safety", "#ask", async (at) => { await at(2.6); await point(page, page.locator(".lp-want b"), false); });
  }
  await close();
}

async function filmProbe() {
  const list = wants("probe-face", "probe-inside", "probe-water", "probe-light", "probe-app"); if (!list.length) return;
  const { page, close } = await wide();
  await page.goto(`${BASE}/bn/probe`); await page.waitForSelector('[data-state="ready"]'); await page.waitForTimeout(1500);
  const tab = (i: number) => page.locator(".pb-bar nav button").nth(i);
  const act: Record<string, () => Promise<void>> = {
    "probe-face": async () => { await tab(0).click(); await page.mouse.move(700, 690); }, "probe-inside": () => tab(1).click(), "probe-water": () => tab(2).click(),
    "probe-light": async () => { await tab(2).click(); await point(page, page.locator(".pb-pick button").nth(0)); }, "probe-app": () => tab(3).click(),
  };
  if (list[0].shot === "probe-light") await tab(2).click();
  for (const s of list) await film(page, s, act[s.shot]);
  await close();
}

// whatever the hour of filming, the phone shows about ten in the morning, so the day's plan is still ahead
const off = 10 - new Date().getUTCHours(), MORNING = `Etc/GMT${off > 0 ? "-" : "+"}${Math.abs(off)}`;

async function filmApp() {
  const list = wants("scan", "decision", "agent", "share", "doctor"); if (!list.length) return;
  const b = await chromium.launch({ channel: "chromium", args: [...GPU, "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-video-capture=${path.resolve(FACE)}`] });
  const phone = await b.newContext({ viewport: { width: 384, height: 816 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "bn-BD", timezoneId: MORNING, permissions: ["camera", "notifications"] }), page = await phone.newPage();
  const open = async () => { await page.goto(`${BASE}/bn`); await page.getByRole("button", { name: "অ্যাপ খুলুন" }).first().click(); await page.waitForURL(/\/scan$/); };
  await open(); await page.waitForTimeout(7000); await open(); // the first run loads the face model
  for (const s of list) {
    if (s.shot === "scan") await film(page, s, async (at) => { await at(say2(s) + 3.5); await roll(page, 330, 3000); });
    if (s.shot === "decision") { await page.goto(`${BASE}/bn/decision`); await page.getByRole("heading", { name: /কেন এই সিদ্ধান্ত/ }).waitFor(); await film(page, s, async (at) => { await at(3.5); await roll(page, 420, 3500); await at(say2(s) + 1); await roll(page, 460, 3000); }); }
    if (s.shot === "agent") {
      await page.goto(`${BASE}/bn/agent`); const box = page.getByLabel("এজেন্টকে বলুন"); await box.waitFor(); await page.waitForTimeout(1200); await box.scrollIntoViewIfNeeded();
      await film(page, s, async (at) => { await at(0.6); await box.pressSequentially("দুপুর ১টায় সানস্ক্রিন মনে করিয়ে দাও", { delay: 70 }); await page.getByLabel("পাঠান").click(); await page.locator('[data-task^="custom:"]').waitFor(); await at(say2(s) - 0.8); await glide(page, '[data-task^="custom:"]', 300, 1400); });
    }
    if (s.shot === "share") { await page.goto(`${BASE}/bn/expert`); const go = page.getByRole("button", { name: "শেয়ার করুন" }).first(); await go.waitFor(); await page.waitForTimeout(900); await film(page, s, async (at) => { await at(1.2); await go.click(); await at(3.6); await page.getByRole("dialog").getByRole("button", { name: /শেয়ার|সম্মত/ }).last().click(); }); }
    if (s.shot === "doctor") {
      const ctx = await b.newContext({ ...SCREEN, locale: "bn-BD" }), d = (await wide(ctx)).page;
      await d.goto(`${BASE}/bn/doctor`); await d.getByRole("button", { name: "ডেমো ডাক্তার হিসেবে ঢুকুন" }).click(); await d.locator("tbody tr").first().waitFor(); await d.waitForTimeout(800);
      await film(d, s, async (at) => { await at(0.8); await glide(d, "table", 90, 1200); await at(3.4); await point(d, d.getByRole("link", { name: "নুসরাত জা." })); await d.getByRole("button", { name: "সারাংশ তৈরি করুন" }).waitFor(); await at(5.2); await glide(d, "h2:has-text", 0, 1).catch(() => null); await d.getByRole("button", { name: "সারাংশ তৈরি করুন" }).evaluate((e) => e.setAttribute("data-ai", "1")); await glide(d, "[data-ai]", 110, 900); await point(d, d.locator("[data-ai]")); });
    }
  }
  await b.close();
}
const roll = (page: Page, by: number, ms: number) => page.evaluate(([by, ms]) => new Promise<void>((done) => {
  const box = [...document.querySelectorAll<HTMLElement>("*")].filter((e) => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY)).sort((a, b) => b.clientHeight - a.clientHeight)[0] ?? document.scrollingElement!;
  const from = box.scrollTop, t0 = performance.now(), step = () => { const k = Math.min(1, (performance.now() - t0) / ms); box.scrollTop = from + by * (k * k * (3 - 2 * k)); if (k < 1) requestAnimationFrame(step); else done(); };
  step();
}), [by, ms] as const);

async function filmLabel() {
  const [s] = wants("label"); if (!s) return;
  const b = await chromium.launch({ channel: "chromium", args: GPU }), ctx = await b.newContext({ ...SCREEN, locale: "bn-BD" }), { page } = await wide(ctx);
  await page.goto(`${BASE}/bn/label`); await page.getByRole("button", { name: "ডেমো বিশেষজ্ঞ হিসেবে ঢুকুন" }).click();
  const canvas = page.getByTestId("lesion-canvas"); await canvas.waitFor(); await page.waitForTimeout(1200); await canvas.scrollIntoViewIfNeeded(); await glide(page, '[data-testid="lesion-canvas"]', 90, 1);
  await film(page, s, async (at) => { const r = (await canvas.boundingBox())!; let i = 0; for (const [x, y] of [[0.36, 0.56], [0.62, 0.6], [0.42, 0.66], [0.55, 0.34]]) { await at(0.8 + i++ * 1.5); await page.mouse.move(r.x + r.width * x, r.y + r.height * y); await page.waitForTimeout(520); await page.mouse.click(r.x + r.width * x, r.y + r.height * y); } });
  await b.close();
}

/* ── words around the picture ── */
const SIDE: Record<string, [string, string[]]> = {
  scan: ["মুখ স্ক্যান, কোনো যন্ত্র ছাড়াই", ["৪৭৮ বিন্দুতে মুখের মানচিত্র", "আলো ও কোণ আগে যাচাই", "ব্রণ গোনার নিজস্ব মডেল: না-দেখা ২৩৮টি ছবিতে ৯৭.৫% এক ধাপের মধ্যে", "ছবিগুলো পূর্ব এশিয়ার, বাংলাদেশের ত্বকে মাপা বাকি"]],
  decision: ["নিয়ম সতর্ক করে, এআই বোঝায়, ডাক্তার ঠিক করেন", ["প্রতিটি তথ্যের উৎস দেখা যায়", "তথ্য কম হলে অ্যাপ বলে, জানি না"]],
  agent: ["বাংলা বোঝে, নিজে কাজ করে", ["সময় ধরে সারাদিনের রুটিন", "রোদ দেখে সানস্ক্রিনের সময়", "অ্যাপ বন্ধ থাকলেও রিমাইন্ডার"]],
  share: ["ডাক্তার মাপ দেখেন, ছবি নয়", ["রোগীর সম্মতি ছাড়া কিছু যায় না", "যেকোনো সময় শেয়ার বন্ধ করা যায়"]],
};
const PH = { x: 1290, y: 28, w: 411, h: 874 };
async function paint() {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H } });
  await p.goto(`${BASE}/bn`, { waitUntil: "networkidle" });
  const font = await p.locator(".lp").evaluate((e) => getComputedStyle(e).fontFamily);
  const draw = async (html: string, w: number, h: number, file: string) => { await p.setViewportSize({ width: w, height: h }); await p.evaluate(async ([html, font]) => { document.body.innerHTML = html; document.body.style.cssText = `margin:0;background:transparent;overflow:hidden;font-family:${font}`; document.documentElement.style.background = "transparent"; await document.fonts.ready; }, [html, font]); await p.waitForTimeout(60); await p.screenshot({ path: file, omitBackground: true }); };
  for (const s of plan) for (const [i, c] of s.cues.entries()) await draw(`<div style="box-sizing:border-box;width:${W}px;height:${BAND}px;background:#0f3a36;color:#fff;display:grid;grid-template-columns:170px 1fr 170px;align-items:center;padding:0 32px"><span style="color:#ffd166;font-size:26px;font-weight:600">${s.part}</span><p style="margin:0;text-align:center;font-size:42px;line-height:1.35;font-weight:600;text-wrap:balance">${c.text}</p><span style="color:#b9d8d1;font-size:19px;line-height:1.35;text-align:right">${s.part === "অ্যাপ" ? "আঁকা মুখ, নমুনা তথ্য" : ""}</span></div>`, W, BAND, `${TMP}/cap-${s.shot}-${i}.png`);
  for (const [id, [h, items]] of Object.entries(SIDE)) await draw(`<svg width="${W}" height="${H}" style="position:absolute;inset:0"><defs><mask id="m"><rect width="100%" height="100%" fill="#fff"/><rect x="${PH.x}" y="${PH.y}" width="${PH.w}" height="${PH.h}" rx="44" fill="#000"/></mask></defs><rect width="100%" height="100%" fill="#1c6b63" mask="url(#m)"/><rect x="${PH.x - 6}" y="${PH.y - 6}" width="${PH.w + 12}" height="${PH.h + 12}" rx="50" fill="none" stroke="#0b2b28" stroke-width="14"/></svg><div style="position:absolute;left:130px;top:0;height:${H}px;width:960px;display:flex;flex-direction:column;justify-content:center;color:#fff"><h1 style="margin:0;font-size:76px;line-height:1.2;font-weight:750;font-stretch:112%;text-wrap:balance">${h}</h1><ul style="margin:36px 0 0;padding:0;list-style:none;font-size:34px;line-height:1.4;color:#e2f2ee">${items.map((x) => `<li style="margin-top:18px;padding-left:28px;border-left:5px solid #ffd166">${x}</li>`).join("")}</ul></div>`, W, H, `${TMP}/side-${id}.png`);
  await b.close();
}

/* ── cutting ── */
async function cut(s: Plan) {
  const dur = s.end - s.start, caps = s.cues.flatMap((_, i) => ["-loop", "1", "-framerate", "30", "-i", `${TMP}/cap-${s.shot}-${i}.png`]), n = s.cues.length, side = s.shot in SIDE;
  const picture = side
    ? `[0]fps=30,scale=${PH.w}:${PH.h}:flags=lanczos,pad=${W}:${H}:${PH.x}:${PH.y},setsar=1[p];[p][${n + 1}]overlay=0:0[v]`
    : `[0]fps=30,scale=${W}:${H}:flags=lanczos,setsar=1[v]`;
  let chain = `${picture};[v]pad=${W}:${H + BAND}:0:0[c0]`;
  s.cues.forEach((c, i) => { chain += `;[c${i}][${i + 1}]overlay=0:${H}:enable='gte(t,${(c.from - s.start - 0.001).toFixed(3)})'[c${i + 1}]`; });
  await run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", `${TMP}/${s.shot}/list.txt`, ...caps, ...(side ? ["-loop", "1", "-framerate", "30", "-i", `${TMP}/side-${s.shot}.png`] : []),
    "-filter_complex", `${chain};[c${n}]format=yuv420p[o]`, "-map", "[o]", "-frames:v", String(Math.round(dur * 30)), "-r", "30", "-c:v", "libx264", "-preset", "medium", "-crf", "18", `${TMP}/${s.shot}.mp4`], { maxBuffer: 1e8 });
}
const stamp = (t: number) => new Date(Math.round(t * 1000)).toISOString().slice(11, 23).replace(".", ",");
const mmss = (t: number) => bn(`${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`);
function words() {
  writeFileSync("pitch/skinmap-pitch.srt", plan.flatMap((s) => s.cues).map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`).join("\n"));
  const extra = readFileSync("pitch/questions.md", "utf8");
  writeFileSync("pitch/PITCH.md", `# স্কিনম্যাপ: ৩ মিনিটের পিচ\n\n<!-- pitch.json থেকে npm run pitch এটি বানায়। কথা বদলাতে pitch.json বদলান। -->\n\n${plan.map((s, i) => `${s.part !== plan[i - 1]?.part ? `## ${s.part}\n\n` : ""}**${mmss(s.start)}** *(${s.do})*\n\n${s.say.map((x) => `> ${x}`).join("\n>\n")}\n`).join("\n")}\n${extra}`);
}

const t0 = Date.now();
words();
await Promise.all([paint(), filmPage(), filmProbe(), filmApp(), filmLabel()]);
const todo = plan.filter((s) => existsSync(`${TMP}/${s.shot}/list.txt`));
for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(cut));
if (todo.length === plan.length) {
  writeFileSync(`${TMP}/all.txt`, plan.map((s) => `file '${TMP}/${s.shot}.mp4'`).join("\n"));
  await run("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", `${TMP}/all.txt`, "-c", "copy", "-movflags", "+faststart", "pitch/skinmap-pitch.mp4"]);
}
console.log(`done in ${Math.round((Date.now() - t0) / 1000)} s`);
