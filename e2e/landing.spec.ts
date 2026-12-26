import { expect, test } from "@playwright/test";
import { ownProfile } from "./helpers";

test("front page: one press starts the demo, and the numbers add up", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("যত্নও শিখুক");
  await page.getByRole("slider").fill("0");
  await expect(page.locator("output")).toContainText("−৳৪,০৭৫");
  await page.getByRole("slider").fill("1000");
  await expect(page.locator("output")).toContainText("৳১,২৯,৬২৫");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Your care should learn");
  await page.getByRole("button", { name: "Open the app" }).first().click();
  await page.waitForURL(/\/bn\/scan$/);
  await page.goto("/bn/agent"); // premium is on, and a full load keeps the guide
  await expect(page.getByText("আজকের পরিকল্পনা")).toBeVisible();
});

test("deck: arrow keys and the list move between slides, and every slide fits the window", async ({ browser }) => {
  for (const viewport of [{ width: 1366, height: 650 }, { width: 1920, height: 930 }]) {
    const page = await (await browser.newContext({ viewport, reducedMotion: "reduce" })).newPage();
    await page.goto("/bn");
    const where = page.locator(".lp-where");
    await expect(async () => { // keys work once the page's script has started
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowRight");
      await expect(where).toContainText("২/১৭", { timeout: 1000 });
    }).toPass();
    await page.keyboard.press("End");
    await expect(where).toContainText("১৭/১৭");
    await where.click();
    await page.getByRole("button", { name: /^১৩\s*ব্যবসা$/ }).click();
    await expect(where).toContainText("১৩/১৭");
    const slider = page.getByRole("slider");
    await slider.focus();
    await page.keyboard.press("ArrowRight"); // moves the slider, not the slide
    await expect(slider).toHaveValue("1050");
    await expect(where).toContainText("১৩/১৭");
    for (const lang of ["bn", "en"]) {
      expect(await page.locator(".lp-slide").evaluateAll((all) => all.filter((s) => s.clientHeight > innerHeight + 1 || s.scrollWidth > s.clientWidth).map((s) => s.id)), `${lang} ${viewport.width}`).toEqual([]);
      if (lang === "bn") await page.getByRole("button", { name: "English" }).click();
    }
    await page.context().close();
  }
});

test("front page never replaces a real person's data with the demo", async ({ page }) => {
  await ownProfile(page, "রিনা");
  await page.goto("/bn");
  await page.getByRole("button", { name: "অ্যাপ খুলুন" }).first().click();
  await page.waitForURL(/\/bn\/home$/);
  expect(await page.evaluate(() => localStorage.getItem("skinmap-app-store") ?? JSON.stringify({ ...localStorage }))).toContain("রিনা");
});
