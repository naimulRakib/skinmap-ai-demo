import { expect, test } from "@playwright/test";
import blocks from "../src/content/bn/routine-blocks.json" with { type: "json" };
import { approvedStaff, login, ownProfile, register, saved, shot } from "./helpers";

const gel = blocks.find((b) => b.id === "gel-moisturizer")!.nameBn;

test("own answers make an own routine, and the account carries it to another phone", async ({ page, browser }) => {
  await ownProfile(page);
  await expect(page.getByText("রিনা").first()).toBeVisible();
  await shot(page, "own-home");
  await page.goto("/bn/routine");
  await page.getByRole("button", { name: /^রাত/ }).click(); // the page opens on morning or night by the clock
  await expect(page.getByText("স্যালিসিলিক এসিড ২%").first()).toBeVisible(); // acne
  await page.getByRole("button", { name: /^সকাল/ }).click();
  await expect(page.getByText(gel).first()).toBeVisible(); // oily
  await page.goto("/bn/decision");
  await expect(page.getByText("এখনো চেক-ইন নেই")).toHaveCount(3); // nothing reported yet: no made-up 100%
  await page.goto("/bn/progress");
  await expect(page.getByText(/এটি নমুনা তথ্য/)).toHaveCount(0); // nobody else's data

  await register(page, "rina@example.com");
  await page.waitForURL(/\/home/);
  await page.goto("/bn/checkin");
  await page.getByPlaceholder("আজকে কেমন লাগল?").fill("প্রথম দিন");
  await page.getByRole("button", { name: /সংরক্ষণ করুন/ }).click();
  await page.waitForURL(/\/decision/);
  await saved(page);
  await shot(page, "account", true);

  const phone2 = await (await browser.newContext()).newPage();
  await login(phone2, "rina@example.com", "wrong password");
  await expect(phone2.getByRole("alert").filter({ hasText: "ঠিক নয়" })).toBeVisible();
  await login(phone2, "rina@example.com");
  await phone2.waitForURL(/\/home/);
  await expect(phone2.getByText("রিনা").first()).toBeVisible();
  await phone2.goto("/bn/checkin");
  await expect(phone2.getByPlaceholder("আজকে কেমন লাগল?")).toHaveValue("প্রথম দিন");

  await page.getByRole("button", { name: "এই ডিভাইস থেকে বের হোন" }).click();
  await page.waitForURL(/\/onboarding/);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain("রিনা");

  phone2.on("dialog", (d) => void d.accept());
  await phone2.goto("/bn/account");
  await phone2.locator("#delete [name=password]").fill("correct horse 42");
  await phone2.getByRole("button", { name: "সব মুছুন" }).click();
  await phone2.waitForURL(/\/onboarding/);
  await login(page, "rina@example.com");
  await expect(page.getByRole("alert").filter({ hasText: "ঠিক নয়" })).toBeVisible(); // gone
});

test("premium: cancelling gives nothing, paying gives 30 days", async ({ page }) => {
  await ownProfile(page, "মিতা");
  await page.goto("/bn/premium");
  await expect(page.locator("#unlock-premium")).toHaveCount(0); // the free unlock is for demo personas only
  await register(page, "mita@example.com", "মিতা");
  await page.waitForURL(/\/home/);
  await page.goto("/bn/premium");
  await shot(page, "premium-pay", true);
  await page.locator("#pay-bkash").click();
  await page.getByRole("link", { name: "বাতিল করুন" }).click();
  await expect(page.getByText("পেমেন্ট বাতিল হয়েছে।")).toBeVisible();
  await page.locator("#pay-bkash").click();
  await page.getByRole("link", { name: "পেমেন্ট সফল ধরে নিন" }).click();
  await expect(page.getByText("পেমেন্ট হয়েছে। প্রিমিয়াম চালু।")).toBeVisible();
  await page.getByRole("link", { name: "এজেন্ট খুলুন" }).click();
  await expect(page.locator('[data-task^="step:am-"]').first()).toBeVisible();
});

test("a real user's shared record reaches an approved doctor, not the demo doctor; the doctor reviews content", async ({ page, browser }) => {
  test.setTimeout(60_000);
  await ownProfile(page, "সুমি");
  await register(page, "sumi@example.com", "সুমি");
  await page.waitForURL(/\/home/);
  await saved(page);
  await page.goto("/bn/expert");
  await page.getByRole("button", { name: "শেয়ার করুন" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: /শেয়ার|সম্মত/ }).last().click();
  await expect(page.getByText("ডাক্তারের পর্যালোচনার অপেক্ষায়")).toBeVisible();
  const id = await page.evaluate(() => JSON.parse(localStorage.getItem("skinmap-clinic-store")!).state.patientId as string);

  const demo = await (await browser.newContext()).newPage();
  await demo.goto("/bn/doctor");
  await demo.getByRole("button", { name: "ডেমো ডাক্তার হিসেবে ঢুকুন" }).click();
  await expect(demo.getByText(/প্রবেশ করেছেন/)).toBeVisible();
  expect(await demo.evaluate((i) => fetch(`/api/v1/patients/${i}`).then((r) => r.status), id)).toBe(404);

  const doctor = await approvedStaff(browser, "doctor", "doc@example.com", "Dr Karim");
  await doctor.goto(`/bn/doctor/patients/${id}`);
  await expect(doctor.getByText("সুমি").first()).toBeVisible();
  await shot(doctor, "doctor-patient", true);
  await doctor.goto("/bn/doctor/review");
  const item = doctor.locator('[data-item="rule:red-flag"]');
  await item.getByRole("button", { name: "অনুমোদন দিন" }).click();
  await expect(item).toContainText("২টির মধ্যে ১টি অনুমোদন");
  await expect(item).toHaveAttribute("data-status", "draft"); // one doctor is not enough
  await shot(doctor, "doctor-review");
});

test("a push message is shown by the service worker with the app closed", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await page.goto("/bn/onboarding");
  await page.evaluate(async () => { await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; });
  // headless Chrome has no notification tray: record what the worker asks the system to show
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  await worker.evaluate(() => {
    const g = globalThis as unknown as { shown: string[]; registration: ServiceWorkerRegistration };
    g.shown = [];
    g.registration.showNotification = async (title, o) => { g.shown.push(`${title}|${o?.body}|${o?.tag}`); };
  });
  const cdp = await context.newCDPSession(page);
  const id = new Promise<string>((ok) => cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => { if (e.registrations[0]) ok(e.registrations[0].registrationId); }));
  await cdp.send("ServiceWorker.enable");
  await cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(page.url()).origin, registrationId: await id, data: JSON.stringify({ title: "সকালের রুটিন", body: "ক্লিনজার", tag: "skinmap-x" }) });
  await expect.poll(() => worker.evaluate(() => (globalThis as unknown as { shown: string[] }).shown)).toEqual(["সকালের রুটিন|ক্লিনজার|skinmap-x"]);
});
