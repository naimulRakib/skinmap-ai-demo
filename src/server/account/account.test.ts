import { beforeAll, describe, expect, it, vi } from "vitest";
import type { AccountState, ShareRequest } from "@/contracts";
import { normalizeLogin } from "@/contracts";
import { DELETE as remove } from "@/app/api/account/route";
import { POST as demo } from "@/app/api/account/demo/route";
import { POST as login } from "@/app/api/account/login/route";
import { POST as logout } from "@/app/api/account/logout/route";
import { GET as me } from "@/app/api/account/me/route";
import { POST as password } from "@/app/api/account/password/route";
import { POST as register } from "@/app/api/account/register/route";
import { GET as getState, PUT as putState } from "@/app/api/account/state/route";
import { GET as adminList, POST as admin } from "@/app/api/admin/users/route";
import { POST as coach } from "@/app/api/ai/coach/route";
import { GET as content } from "@/app/api/content/status/route";
import { GET as getReview, POST as review } from "@/app/api/review/route";
import { GET as patients } from "@/app/api/v1/patients/route";
import { GET as patient } from "@/app/api/v1/patients/[id]/route";
import { GET as advice } from "@/app/api/v1/patients/[id]/advice/route";
import { POST as consult } from "@/app/api/v1/patients/[id]/consultations/route";
import { POST as accept } from "@/app/api/v1/consultations/[cid]/accept/route";
import { DELETE as unshare, POST as share } from "@/app/api/v1/share/route";
import { all, one, run } from "@/server/db";
import { mergeStates } from "@/lib/account-merge";
import { clinic } from "@/server/clinic/store";
import { createUser, hashPassword, startSession } from "./session";
import { sampleState } from "./fixtures";

const req = (body?: unknown, cookie = "", method = "POST", site = "same-origin", url = "http://x/") =>
  new Request(url, { method, headers: { cookie, "sec-fetch-site": site, "content-type": "application/json" }, ...(method !== "GET" && { body: JSON.stringify(body ?? {}) }) });
const cookieOf = (r: Response) => r.headers.get("set-cookie")!.split(";")[0];
const PW = "ভালো-পাসওয়ার্ড-১";
const signUp = async (login: string, extra: object = {}) => register(req({ login, name: "রিনা", password: PW, agreed: true, ...extra }));
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });

let adminCookie = "";
beforeAll(async () => {
  adminCookie = startSession(createUser({ login: "admin@x.bd", name: "A", passHash: await hashPassword("x"), role: "admin", status: "active" })!).split(";")[0];
  vi.stubEnv("CLINIC_DATA_DIR", process.env.SKINMAP_DATA_DIR!);
});

it("accepts emails and Bangladeshi mobile numbers in the ways people write them", () => {
  for (const s of ["01712345678", "+880 1712-345678", "8801712345678", "০১৭১২৩৪৫৬৭৮"]) expect(normalizeLogin(s)).toBe("01712345678");
  expect(normalizeLogin(" Rina@Mail.com ")).toBe("rina@mail.com");
  for (const s of ["0171234567", "02712345678", "rina", "a@b", ""]) expect(normalizeLogin(s)).toBeNull();
});

describe("sign-up and sign-in", () => {
  it("creates an account, keeps no readable secret, and signs in by any spelling of the number", async () => {
    const r = await signUp("01712345678");
    expect(r.status).toBe(201);
    expect(r.headers.get("set-cookie")).toMatch(/HttpOnly; SameSite=Lax/);
    const dump = JSON.stringify([all("SELECT * FROM users"), all("SELECT * FROM sessions")]);
    expect(dump).not.toContain(PW);
    expect(dump).not.toContain(cookieOf(r).split("=")[1]);
    expect((await signUp("+8801712345678")).status).toBe(409);
    const ok = await login(req({ login: "০১৭১২৩৪৫৬৭৮", password: PW }));
    expect(ok.status).toBe(200);
    expect((await (await me(req(undefined, cookieOf(ok), "GET"))).json()).user).toMatchObject({ role: "user", premiumUntil: 0 });
  });
  it("needs consent, a decent password and our own page", async () => {
    expect((await signUp("a@b.com", { agreed: false })).status).toBe(400);
    expect((await signUp("a@b.com", { password: "short" })).status).toBe(400);
    expect((await signUp("a@b.com", { role: "admin" })).status).toBe(400);
    expect((await register(req({ login: "a@b.com", name: "রিনা", password: PW, agreed: true }, "", "POST", "cross-site"))).status).toBe(403);
  });
  it("gives the same answer for a wrong password and an unknown person, and stops guessing", async () => {
    const wrong = await login(req({ login: "01712345678", password: "nope" }));
    const none = await login(req({ login: "01799999999", password: "nope" }));
    expect([wrong.status, await wrong.json()]).toEqual([none.status, await none.json()]);
    await signUp("guess@x.com");
    for (let i = 0; i < 8; i++) await login(req({ login: "guess@x.com", password: "no" }));
    expect((await login(req({ login: "guess@x.com", password: PW }))).status).toBe(429);
  });
  it("sign-out and a password change end old sessions", async () => {
    const a = cookieOf(await signUp("out@x.com"));
    const b = cookieOf(await login(req({ login: "out@x.com", password: PW })));
    expect((await password(req({ current: "bad", next: "another-one-2" }, a))).status).toBe(401);
    const c = cookieOf(await password(req({ current: PW, next: "another-one-2" }, a)));
    expect((await getState(req(undefined, b, "GET"))).status).toBe(401);
    expect((await getState(req(undefined, c, "GET"))).status).toBe(200);
    await logout(req({}, c));
    expect((await getState(req(undefined, c, "GET"))).status).toBe(401);
  });
});

describe("saved copy", () => {
  it("stores it per person, refuses to overwrite a newer one, and rejects demo personas", async () => {
    const a = cookieOf(await signUp("s1@x.com")), b = cookieOf(await signUp("s2@x.com"));
    const put = (c: string, rev: number, state: unknown) => putState(req({ rev, state }, c, "PUT"));
    expect(await (await put(a, 0, sampleState())).json()).toEqual({ rev: 1 });
    const stale = await put(a, 0, sampleState());
    expect(stale.status).toBe(409);
    expect((await stale.json()).state.profile.displayName).toBe("রিনা");
    expect((await (await getState(req(undefined, b, "GET"))).json()).state).toBeNull();
    const demoProfile = sampleState();
    (demoProfile.profile as { isSynthetic: boolean }).isSynthetic = true;
    expect((await put(b, 0, demoProfile)).status).toBe(400);
  });
  it("joins what two devices recorded and never drops a warning sign", () => {
    const mine: AccountState = { ...sampleState(), ticks: { "2026-12-24": ["am-1"], "2026-12-25": ["pm-1"] }, reports: { "2026-12-25": { profileId: "me-1", irritationLevel: 0, redFlags: [], note: null } } };
    const theirs: AccountState = { ...sampleState(), ticks: { "2026-12-25": ["am-1"] }, reports: { "2026-12-25": { profileId: "me-1", irritationLevel: 2, redFlags: ["breathing"], note: "x" }, "2026-12-20": { profileId: "me-1", irritationLevel: 1, redFlags: [], note: null } }, scans: [{ ts: 5 }] };
    const m = mergeStates(mine, theirs);
    expect(m.ticks["2026-12-25"].sort()).toEqual(["am-1", "pm-1"]);
    expect(m.reports["2026-12-25"]).toMatchObject({ irritationLevel: 2, redFlags: ["breathing"], note: "x" });
    expect(Object.keys(m.reports)).toHaveLength(2);
    expect(m.scans).toEqual([{ ts: 5 }]);
  });
});

const snapshot = (shareId: string): ShareRequest => ({ shareId, profile: { displayName: "রিনা", skinTendency: "oily", mainConcern: "ব্রণ", cityId: "dhaka" }, routine: { steps: [{ id: "am-1", blockId: "sunscreen", period: "morning" }], changedAt: "2026-12-01" }, checkIns: [], measurements: [], scans: [] });
const staffCookie = async (login: string, role: "doctor" | "expert") => {
  expect((await signUp(login, { role })).status).toBe(400); // no BMDC number
  const r = await signUp(login, { role, license: "A-12345" });
  expect(await r.json()).toEqual({ pending: true });
  expect(r.headers.get("set-cookie")).toBeNull();
  const blocked = await login_(login);
  expect([blocked.status, (await blocked.json()).error]).toEqual([403, "pending"]);
  const u = one<{ id: string }>("SELECT id FROM users WHERE login = ?", login)!;
  expect((await admin(req({ id: u.id, action: "approve" }, adminCookie))).status).toBe(200);
  return cookieOf(await login_(login));
};
const login_ = (l: string) => login(req({ login: l, password: PW }));

describe("who sees which patient", () => {
  it("a real person's record: approved doctors and the person only", async () => {
    const user = cookieOf(await signUp("p1@x.com")), other = cookieOf(await signUp("p2@x.com"));
    const pid = (await (await share(req(snapshot("share-0001"), user))).json()).patientId as string;
    const doctor = await staffCookie("doc@x.com", "doctor"), expert = await staffCookie("exp@x.com", "expert");
    const demoDoctor = cookieOf(await demo(req({ role: "doctor" })));
    const see = async (c: string, key?: string) => (await patient(new Request("http://x/", { headers: { cookie: c, "sec-fetch-site": "same-origin", ...(key && { "x-api-key": key }) } }), id(pid))).status;
    expect(await see(doctor)).toBe(200);
    expect(await see(demoDoctor)).toBe(404);
    expect(await see("", "demo-clinic-key")).toBe(404);
    expect(await see(expert)).toBe(403);
    expect(await see(user)).toBe(403);
    expect((await (await patients(req(undefined, demoDoctor, "GET"))).json()).patients.some((p: { id: string }) => p.id === pid)).toBe(false);

    const made = await consult(req({ doctor: "Someone Else", assessment: "a", plan: "p", routineChanges: [{ action: "add", blockId: "niacinamide", period: "evening" }], followUpDays: 7, aiAssisted: false }, doctor), id(pid));
    const c = (await made.json()).consultation;
    expect(c.doctor).toBe("রিনা"); // the account's name, not what was typed
    expect((await advice(req(undefined, other, "GET"), id(pid))).status).toBe(404);
    expect((await advice(req(undefined, "", "GET"), id(pid))).status).toBe(404);
    expect((await (await advice(req(undefined, user, "GET"), id(pid))).json()).consultation.id).toBe(c.id);
    const cid = { params: Promise.resolve({ cid: c.id as string }) };
    expect((await accept(req({}, other), cid)).status).toBe(404);
    expect((await accept(req({}, user), cid)).status).toBe(200);

    // who opened the record: several requests in ten minutes are one visit
    const seen = clinic.views(pid).length;
    const now = Date.now() + 3_600_000;
    clinic.noteView(pid, "ডা. পরীক্ষা", now);
    clinic.noteView(pid, "ডা. পরীক্ষা", now + 60_000);
    expect(clinic.views(pid)).toHaveLength(seen + 1);
    clinic.noteView(pid, "ডা. পরীক্ষা", now + 660_000);
    expect(clinic.views(pid)).toHaveLength(seen + 2);
    expect(clinic.views(pid)[0]).toEqual({ viewer: "ডা. পরীক্ষা", at: now + 660_000 });
    // knowing the share id does not help anyone else
    await share(req({ ...snapshot("share-0001"), profile: { ...snapshot("x").profile, displayName: "ভুয়া" } }, other));
    expect((await clinic.patient(pid))!.displayName).toBe("রিনা");
    expect((await (await unshare(req({ shareId: "share-0001" }, user, "DELETE"))).json()).deleted).toBe(true);
    expect(await clinic.patient(pid)).toBeNull();
    expect(await clinic.consultation(c.id)).toBeNull();
    expect(clinic.views(pid)).toEqual([]); // the list of who looked goes with the record
  });

  it("without demo mode nothing opens by default", async () => {
    const demoDoctor = cookieOf(await demo(req({ role: "doctor" })));
    vi.stubEnv("SKINMAP_DEMO", "false");
    try {
      expect((await patients(req(undefined, demoDoctor, "GET"))).status).toBe(401);
      expect((await patients(new Request("http://x/", { headers: { "x-api-key": "demo-clinic-key" } }))).status).toBe(401);
      expect((await demo(req({ role: "doctor" }))).status).toBe(404);
      expect((await share(req(snapshot("share-0002")))).status).toBe(401);
      expect((await coach(req({}))).status).toBe(402);
    } finally {
      vi.stubEnv("SKINMAP_DEMO", "true");
    }
  });
});

it("admin actions: only admins, never on themselves, and a block signs the person out", async () => {
  const c = cookieOf(await signUp("blk@x.com"));
  const u = one<{ id: string }>("SELECT id FROM users WHERE login = 'blk@x.com'")!;
  expect((await admin(req({ id: u.id, action: "approve" }, c))).status).toBe(403);
  expect((await adminList(req(undefined, c, "GET"))).status).toBe(403);
  const list = await (await adminList(req(undefined, adminCookie, "GET"))).json();
  expect(JSON.stringify(list.users)).not.toContain("blk@x.com"); // ordinary users are not browsable
  expect(JSON.stringify(list)).not.toContain("pass_hash");
  await admin(req({ id: u.id, action: "premium", days: 30 }, adminCookie));
  expect((await (await me(req(undefined, c, "GET"))).json()).user.premiumUntil).toBeGreaterThan(Date.now() + 29 * 86_400_000);
  const { password: fresh } = await (await admin(req({ id: u.id, action: "reset-password" }, adminCookie))).json();
  const c2 = cookieOf(await login(req({ login: "blk@x.com", password: fresh })));
  await admin(req({ id: u.id, action: "block" }, adminCookie));
  expect((await getState(req(undefined, c2, "GET"))).status).toBe(401);
  const self = one<{ id: string }>("SELECT id FROM users WHERE role = 'admin'")!;
  expect((await admin(req({ id: self.id, action: "block" }, adminCookie))).status).toBe(400);
});

it("deleting an account removes the person everywhere", async () => {
  const c = cookieOf(await signUp("del@x.com"));
  const u = one<{ id: string }>("SELECT id FROM users WHERE login = 'del@x.com'")!;
  await putState(req({ rev: 0, state: sampleState() }, c, "PUT"));
  const pid = (await (await share(req(snapshot("share-0003"), c))).json()).patientId as string;
  run("INSERT INTO payments (invoice, user_id, plan, amount, days, status, created_at) VALUES ('SMx', ?, 'premium', '99.00', 30, 'paid', 1)", u.id);
  expect((await remove(req({ password: "bad" }, c, "DELETE"))).status).toBe(401);
  expect((await remove(req({ password: PW }, c, "DELETE"))).status).toBe(200);
  expect(await clinic.patient(pid)).toBeNull();
  for (const t of ["user_state", "sessions", "push_subs"]) expect(one(`SELECT 1 FROM ${t} WHERE user_id = ?`, u.id)).toBeUndefined();
  expect(one<{ user_id: null }>("SELECT user_id FROM payments WHERE invoice = 'SMx'")!.user_id).toBeNull();
});

it("content becomes reviewed after two doctors approve this exact version", async () => {
  const d1 = await staffCookie("r1@x.com", "doctor"), d2 = await staffCookie("r2@x.com", "doctor");
  const demoDoctor = cookieOf(await demo(req({ role: "doctor" })));
  const items = (await (await getReview(req(undefined, d1, "GET"))).json()).items as { id: string; version: string; status: string }[];
  expect(items.every((i) => i.status === "draft")).toBe(true);
  const it0 = items.find((i) => i.id === "block:sunscreen")!;
  const vote = (c: string, over: object = {}) => review(req({ itemId: it0.id, version: it0.version, verdict: "approved", comment: "", ...over }, c));
  expect((await vote(adminCookie)).status).toBe(403);
  expect((await vote(d1, { version: "old" })).status).toBe(409);
  expect((await vote(d1, { verdict: "changes" })).status).toBe(400);
  await vote(d1);
  await vote(d1);
  const reviewed = async () => (await (await content()).json()).reviewedBlocks;
  expect(await reviewed()).toEqual([]);
  await vote(demoDoctor);
  expect(await reviewed()).toEqual(["sunscreen"]); // in the demo a demo doctor's vote counts
  vi.stubEnv("SKINMAP_DEMO", "");
  expect(await reviewed()).toEqual([]); // for real users it does not
  await vote(d2);
  expect(await reviewed()).toEqual(["sunscreen"]);
  vi.stubEnv("SKINMAP_DEMO", "true");
  await vote(d2, { verdict: "changes", comment: "SPF" });
  expect(await reviewed()).toEqual([]);
});
