import { expect, test } from "@playwright/test";

test("3D probe page: every scene opens, zones and signals can be picked, all in Bengali", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/bn");
  await page.getByRole("link", { name: "প্রোবটি 3D-তে দেখুন" }).first().click();
  await expect(page.locator('[data-state="ready"]')).toBeVisible({ timeout: 25_000 });
  const h1 = page.getByRole("heading", { level: 1 });
  await expect(h1).toContainText("মুখে ধরলেই");
  await page.keyboard.press("ArrowRight");
  await expect(h1).toContainText("পাঁচটি সেন্সর");
  await page.keyboard.press("ArrowRight");
  await page.getByRole("button", { name: "পিএইচ" }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText("পিএইচ");
  await page.getByRole("button", { name: "অ্যাপে যায়" }).click();
  await page.getByRole("button", { name: "থুতনি" }).click();
  await expect(page.getByRole("button", { name: "থুতনি" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(/এখনো হাতে তৈরি হয়নি/)).toBeVisible(); // never shown as a finished device
  await page.getByRole("button", { name: "অ্যাপ খুলুন" }).click();
  await page.waitForURL(/\/bn\/scan$/);
  expect(errors).toEqual([]);
});
