import { expect, type Browser, type Page } from "@playwright/test";
import path from "node:path";

const SHOTS = process.env.SHOTS_DIR;
export const shot = async (p: Page, name: string, fullPage = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage }); };
export const PASSWORD = "correct horse 42";

export async function startDemo(page: Page) {
  await page.goto("/bn/onboarding");
  await page.locator("#onboarding-get-started").click();
  await page.waitForURL(/\/home/);
}
/** The real first run: own answers, no demo persona. */
export async function ownProfile(page: Page, name = "রিনা") {
  await page.goto("/bn/onboarding");
  await page.locator("#onboarding-own").click();
  await fillProfile(page, name);
}
export async function fillProfile(page: Page, name: string) {
  await page.getByLabel("আপনার নাম").fill(name);
  const pick = (legend: string, n: number) => page.getByRole("group", { name: legend }).getByRole("button").nth(n).click();
  await page.getByRole("group", { name: "প্রধানত কী ঠিক করতে চান?" }).getByRole("button", { name: /ব্রণ/ }).first().click();
  await page.getByRole("group", { name: "আপনার ত্বক কেমন?" }).getByRole("button", { name: /তৈলাক্ত/ }).first().click();
  await pick("সানস্ক্রিন কত ঘন ঘন লাগান?", 0);
  await page.getByRole("group", { name: "নিচের কোনোটি কি আপনার বেলায় ঠিক?" }).getByRole("button", { name: "না", exact: true }).click();
  await page.getByRole("button", { name: "আমার রুটিন তৈরি করুন" }).click();
  await page.waitForURL(/\/home/);
}
export async function register(page: Page, login: string, name = "রিনা") {
  await page.goto("/bn/login");
  await page.getByRole("button", { name: "নতুন? অ্যাকাউন্ট খুলুন" }).click();
  await page.getByLabel("নাম", { exact: true }).fill(name);
  await page.getByLabel("ইমেইল বা মোবাইল নম্বর").fill(login);
  await page.getByLabel(/পাসওয়ার্ড/).fill(PASSWORD);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "অ্যাকাউন্ট খুলুন" }).click();
}
export async function login(page: Page, id: string, password = PASSWORD) {
  await page.goto("/bn/login");
  await page.getByLabel("ইমেইল বা মোবাইল নম্বর").fill(id);
  await page.getByLabel(/পাসওয়ার্ড/).fill(password);
  await page.getByRole("button", { name: "প্রবেশ করুন", exact: true }).click();
}
export const saved = async (page: Page) => {
  await page.goto("/bn/account");
  await expect(page.locator("#sync-status")).toHaveAttribute("data-saved", "true", { timeout: 10_000 });
};

/** A doctor or labelling expert: applies, waits, is approved by the admin, signs in. Returns the signed-in page. */
export async function approvedStaff(browser: Browser, role: "doctor" | "expert", id: string, name: string): Promise<Page> {
  const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const p = await ctx.newPage();
  const en = role === "doctor";
  await p.goto(en ? "/bn/doctor" : "/bn/label");
  await p.getByRole("button", { name: en ? "New here? Apply for access" : "নতুন? আবেদন করুন" }).click();
  await p.locator("[name=name]").fill(name);
  await p.locator("[name=login]").fill(id);
  await p.locator("[name=license]").fill("A-12345");
  await p.locator("[name=password]").fill(PASSWORD);
  await p.locator("[name=agreed]").check();
  await p.getByRole("button", { name: en ? "Apply for access" : "আবেদন করুন", exact: true }).click();
  await expect(p.getByRole("status")).toBeVisible();

  const adminCtx = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const admin = await adminCtx.newPage();
  admin.on("dialog", (d) => void d.accept());
  await admin.goto("/bn/admin");
  await admin.locator("[name=login]").fill("admin@example.com");
  await admin.locator("[name=password]").fill(process.env.E2E_ADMIN_PASSWORD!);
  await admin.getByRole("button", { name: "প্রবেশ করুন", exact: true }).click();
  const row = admin.locator(`[data-login="${id}"]`);
  await expect(row).toBeVisible();
  await shot(admin, "admin");
  await row.getByRole("button", { name: "অনুমোদন" }).click();
  await expect(admin.getByRole("status")).toContainText("হয়েছে");
  await adminCtx.close();

  await p.locator("[name=login]").fill(id);
  await p.locator("[name=password]").fill(PASSWORD);
  await p.getByRole("button", { name: en ? "Sign in" : "প্রবেশ করুন", exact: true }).click();
  await expect(p.getByText(en ? `Signed in as: ${name}` : `প্রবেশ করেছেন: ${name}`)).toBeVisible();
  return p;
}
