import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { startDemo } from "./helpers";

const start = startDemo;
/** Text a person can really see: not the same colour as what is behind it. */
const readable = (page: Page, name: string) => page.getByRole("button", { name }).evaluate((el) => {
  const c = getComputedStyle(el);
  return c.backgroundColor !== "rgba(0, 0, 0, 0)" && c.backgroundColor !== c.color;
});

test("a reported warning sign is visible, survives a refresh and leads to help", async ({ page }) => {
  await start(page);
  await page.goto("/bn/checkin");
  await page.getByRole("button", { name: "শ্বাস নিতে কষ্ট" }).click();
  await expect.poll(() => readable(page, "শ্বাস নিতে কষ্ট")).toBe(true);
  await page.getByPlaceholder("আজকে কেমন লাগল?").fill("পরীক্ষা");
  await page.getByRole("button", { name: /সংরক্ষণ করুন/ }).click();
  await page.waitForURL(/\/decision/);
  await expect(page.getByRole("heading", { name: "জরুরি পরামর্শ নিন" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "জরুরি পরামর্শ নিন" })).toBeVisible();
  await expect(page.getByText("শ্বাস নিতে কষ্ট")).toBeVisible();
  await expect(page.locator('a[href="tel:999"]')).toBeVisible();
  await expect(page.getByText(/adherence7d|redFlags|visualTrend/)).toHaveCount(0);
  await page.goto("/bn/checkin");
  await expect(page.getByPlaceholder("আজকে কেমন লাগল?")).toHaveValue("পরীক্ষা");
});

test("share, doctor's plan, accept, stop sharing", async ({ page, context, request }) => {
  await start(page);
  await page.goto("/bn/expert");
  await page.getByRole("button", { name: "শেয়ার করুন" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /শেয়ার|সম্মত/ }).last().click();
  await expect(page.getByText("ডাক্তারের পর্যালোচনার অপেক্ষায়")).toBeVisible();
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("skinmap-clinic-store")!).state.patientId as string);

  const doctor = await context.newPage();
  await doctor.goto(`/bn/doctor/patients/${id}`);
  await doctor.getByRole("button", { name: "ডেমো ডাক্তার হিসেবে ঢুকুন" }).click();
  await expect(doctor.getByText("সরাসরি অ্যাপ থেকে")).toBeVisible();
  await doctor.getByRole("textbox", { name: "মূল্যায়ন" }).fill("Stable");
  await doctor.getByRole("textbox", { name: "পরিকল্পনা", exact: true }).fill("Add ceramide at night");
  await doctor.getByRole("button", { name: "পরিবর্তন যোগ করুন" }).click();
  await doctor.getByRole("button", { name: "রোগীকে পাঠান" }).last().click();

  await expect(page.getByText("ডাক্তার আপনার তথ্য দেখেছেন")).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("#record-views")).toContainText("কে দেখেছেন (১)"); // the patient sees who opened the record
  await page.getByRole("button", { name: "পরিবর্তন গ্রহণ করুন" }).click();
  await expect(page.getByText("রুটিনে যোগ হয়েছে। রুটিন পাতায় দেখুন।")).toBeVisible();

  await page.getByRole("button", { name: "শেয়ার বন্ধ" }).click();
  await expect(page.getByRole("button", { name: "শেয়ার করুন" }).first()).toBeVisible();
  expect((await request.get(`/api/v1/patients/${id}`, { headers: { "x-api-key": "demo-clinic-key" } })).status()).toBe(404);
});

test("sensor reading, assistant, own scans, export and delete", async ({ page }) => {
  await start(page);
  await page.goto("/bn/sensor");
  await page.getByRole("button", { name: "পরিমাপ শুরু করুন" }).click();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem("skinmap-sensor-store") ?? "{}").state?.measurements?.length ?? 0), { timeout: 25_000 }).toBeGreaterThan(0);

  await page.goto("/bn/assistant");
  await page.getByPlaceholder("আপনার প্রশ্ন লিখুন").fill("মুখ ফুলে গেছে");
  await page.getByRole("button", { name: "পাঠান" }).click();
  await expect(page.getByText(/জরুরি বিভাগে যান/)).toBeVisible();

  await page.goto("/bn/progress");
  await expect(page.getByText(/এটি নমুনা তথ্য/)).toBeVisible();
  await page.evaluate(() => {
    const scan = (ts: number, count: number) => ({ v: 1, ts, quality: { blur: 200, brightness: 120, yaw: 0, pitch: 0, ok: true, reasons: [] }, ita: 30, toneGroup: { fitzpatrick: 4, monk: 6 }, regions: [{ name: "nose", rednessIdx: 12, spotCount: 1, spotAreaPct: 1, shineIdx: 0.2, textureIdx: 3, confidence: 0.9 }], faceAcne: { count, lesions: [] }, mode: "live" });
    localStorage.setItem("skinmap-vision-store", JSON.stringify({ state: { results: [scan(Date.now(), 7), scan(Date.now() - 86_400_000, 12)] }, version: 0 }));
  });
  await page.reload();
  await expect(page.getByRole("row", { name: /ব্রণের সংখ্যা/ })).toContainText("১২");
  await expect(page.getByRole("row", { name: /ব্রণের সংখ্যা/ })).toContainText("৭");

  await page.goto("/bn/privacy");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "সব ডেটা ডাউনলোড করুন" }).click()]);
  const data = JSON.parse(await readFile(await file.path(), "utf8"));
  expect(data.sensorMeasurements.length).toBeGreaterThan(0);
  expect(data.faceScans).toHaveLength(2);
  page.on("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "সব ডেটা মুছুন" }).click();
  await page.waitForURL(/\/onboarding/);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("skinmap-vision-store")!).state.results.length + JSON.parse(localStorage.getItem("skinmap-sensor-store")!).state.measurements.length)).toBe(0);
});

test("a visitor without a profile is taken to the start, and the demo panel fits the screen", async ({ page }) => {
  for (const p of ["home", "routine", "decision"]) {
    await page.goto(`/bn/${p}`);
    await page.waitForURL(/\/onboarding/);
  }
  await expect(page.getByRole("tablist")).toHaveCount(0);
  await start(page);
  await page.goto("/bn/routine");
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
  await expect(async () => { // the shortcut works once the page knows this is a demo server
    if (!(await page.locator("#demo-director-close").isVisible())) await page.keyboard.press("d");
    await expect(page.locator("#demo-director-close")).toBeInViewport({ timeout: 500 });
  }).toPass({ timeout: 5000 });
  await expect(page.locator("#demo-reset")).toBeInViewport();
});
