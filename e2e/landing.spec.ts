import { expect, test } from "@playwright/test";
import { ownProfile } from "./helpers";

test("front page: one press starts the demo, and the numbers add up", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("গাঢ় ত্বক");
  await page.getByRole("slider").fill("50000");
  await expect(page.locator("output")).toContainText("৪৯,৫০,০০০");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("darker skin");
  await page.getByRole("button", { name: "Open the app" }).first().click();
  await page.waitForURL(/\/bn\/scan$/);
  await page.goto("/bn/agent"); // premium is on, and a full load keeps the guide
  await expect(page.getByText("আজকের পরিকল্পনা")).toBeVisible();
});

test("front page never replaces a real person's data with the demo", async ({ page }) => {
  await ownProfile(page, "রিনা");
  await page.goto("/bn");
  await page.getByRole("button", { name: "অ্যাপ খুলুন" }).first().click();
  await page.waitForURL(/\/bn\/home$/);
  expect(await page.evaluate(() => localStorage.getItem("skinmap-app-store") ?? JSON.stringify({ ...localStorage }))).toContain("রিনা");
});
