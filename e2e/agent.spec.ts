import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

/**
 * Agent, premium, photo consent and expert labelling. Needs a running app started with LABEL_ACCESS_CODE=testcode and a
 * throw-away SKINMAP_DATASET_DIR; the photo test also needs services/vision.
 */
const SHOTS = process.env.SHOTS_DIR;
const shot = async (p: Page, name: string, fullPage = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage }); };

test.beforeEach(async ({ page }) => {
  await page.clock.install({ time: new Date("2026-12-25T07:12:00") });
  await page.goto("/bn/onboarding");
  await page.locator("#onboarding-get-started").click();
  await page.waitForURL(/\/home/);
});

test("free reminders, premium schedule, Bengali commands and tracking", async ({ page }) => {
  await shot(page, "home");
  await expect(page.getByRole("alert").filter({ hasText: "সকালের রুটিন" })).toBeVisible();

  await page.goto("/bn/agent");
  await expect(page.locator("[data-task]")).toHaveCount(2);
  await shot(page, "agent-free");

  await page.goto("/bn/premium");
  await shot(page, "premium");
  await page.locator("#unlock-premium").click();
  await page.getByRole("link", { name: "এজেন্ট খুলুন" }).click();
  await expect(page.locator('[data-task="step:am-2"]')).toBeVisible();
  await expect(page.getByText(/Claude লিখেছে|নিয়মভিত্তিক সারাংশ/)).toBeVisible();

  await page.getByLabel("এজেন্টকে বলুন").fill("দুপুর ১টায় সানস্ক্রিন মনে করিয়ে দাও");
  await page.getByLabel("পাঠান").click();
  await expect(page.locator('[data-task^="custom:"]')).toContainText("১:০০");
  await shot(page, "agent-premium");

  await page.locator('[data-task="step:am-1"] button[aria-pressed]').click();
  await expect(page.locator('[data-task="step:am-1"]')).toHaveAttribute("data-status", "done");
  // the tick survives a reload and is the same one the routine and check-in pages show
  await page.goto("/bn/checkin");
  await page.getByRole("button", { name: /সংরক্ষণ করুন/ }).click();
  await page.waitForURL(/\/decision/);
  await page.goto("/bn/agent");
  await expect(page.locator('[data-task="step:am-1"]')).toHaveAttribute("data-status", "done");
  await expect(page.locator('[data-task="checkin"]')).toHaveAttribute("data-status", "done");
});

test("sensor works without the Python simulator", async ({ page }) => {
  await page.goto("/bn/sensor");
  await expect(page.getByText("সংযুক্ত", { exact: true })).toBeVisible();
  await page.clock.runFor(3000);
  await page.getByRole("button", { name: "পরিমাপ শুরু করুন" }).click();
  await page.clock.runFor(10_000);
  await expect(page.getByText("এখনো কোনো পরিমাপ নেই", { exact: false })).toHaveCount(0);
  await shot(page, "sensor");
});

test("photo: cloud and training consent are separate, two experts label it, the owner deletes it", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const sent: string[] = [];
  page.on("request", (r) => { if (r.method() === "POST" && /ai\/photo|labeling/.test(r.url())) sent.push(new URL(r.url()).pathname); });
  await page.goto("/bn/scan");
  await page.getByTestId("photo-input").setInputFiles("services/vision/tests/fixtures/portrait.jpg");
  await expect(page.locator("#cloud-analyze")).toBeVisible({ timeout: 60_000 });
  await page.locator("#cloud-analyze").click();
  expect(sent).toEqual([]); // nothing leaves before the user agrees
  await page.locator("#cloud-agree").scrollIntoViewIfNeeded();
  await shot(page, "photo-consent");
  await page.locator("#cloud-agree").click();
  await expect(page.locator("[data-source]")).toBeVisible({ timeout: 70_000 });
  await page.locator("[data-source]").scrollIntoViewIfNeeded();
  await shot(page, "photo-result");

  await page.locator("#contribute-open").click();
  await expect(page.locator("#contribute-send")).toBeDisabled();
  await page.locator("#contribute-adult").check();
  await page.locator("#contribute-agree").check();
  await page.locator("#contribute-send").scrollIntoViewIfNeeded();
  await shot(page, "contribute");
  await page.locator("#contribute-send").click();
  await expect(page.getByText("ধন্যবাদ!")).toBeVisible();
  expect(sent).toEqual(["/api/ai/photo", "/api/labeling/samples"]);

  for (const name of ["ডা. ক", "ডা. খ"]) {
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
    const p = await ctx.newPage();
    await p.goto("/bn/label");
    await p.getByLabel("আপনার নাম").fill(name);
    await p.getByLabel("প্রবেশ কোড").fill("testcode");
    await p.getByRole("button", { name: "প্রবেশ করুন" }).click();
    const canvas = p.getByTestId("lesion-canvas");
    await expect(canvas.locator("svg")).toBeVisible();
    const b = (await canvas.boundingBox())!;
    await p.mouse.move(b.x + b.width * 0.35, b.y + b.height * 0.55);
    await p.mouse.down();
    await p.mouse.move(b.x + b.width * 0.35 + 16, b.y + b.height * 0.55, { steps: 3 });
    await p.mouse.up();
    await p.getByRole("button", { name: "হালকা" }).click();
    await p.getByRole("button", { name: "৪", exact: true }).click();
    await shot(p, "label");
    await p.getByRole("button", { name: "জমা দিন ও পরেরটি" }).click();
    await expect(p.getByText("আঁকা নমুনা, ট্রেনিংয়ে যাবে না")).toBeVisible();
    if (name === "ডা. খ") {
      await p.getByRole("button", { name: "ট্রেনিং ডেটা এক্সপোর্ট" }).click();
      await expect(p.getByText("১টি ছবি:")).toBeVisible();
      await shot(p, "label-demo");
    }
    await ctx.close();
  }

  await page.goto("/bn/privacy");
  await shot(page, "privacy");
  await page.getByRole("button", { name: "ছবি মুছুন" }).click();
  await expect(page.getByText("০টি")).toBeVisible();
});
