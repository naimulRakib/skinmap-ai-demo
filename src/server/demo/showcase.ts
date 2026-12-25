import { createUser, demoMode } from "@/server/account/session";
import { one, run, tx } from "@/server/db";
import { REVIEW_ITEMS, versionOf } from "@/server/review/items";

/**
 * Fills an empty demo database so every screen has something to show: two fictional doctors' reviews and one application waiting
 * for the admin. Needs SKINMAP_SHOWCASE=true on top of demo mode, which `npm run demo` sets together with its own database folder.
 * The doctors are demo accounts: outside demo mode their votes count for nothing.
 */
const OPEN = ["rule:red-flag", "rule:sun"]; // one approval so far: the demo doctor's vote completes them live
const CHANGE = "block:azelaic-acid-10";

export function seedShowcase() {
  if (!demoMode() || process.env.SKINMAP_SHOWCASE !== "true" || one("SELECT 1 FROM settings WHERE key = 'showcase'")) return;
  tx(() => {
    const [a, b] = ["নাসরিন", "কবীর"].map((n, i) => createUser({ id: `demo-reviewer-${i + 1}`, login: `demo-reviewer-${i + 1}`, name: `ডা. ${n} (কাল্পনিক)`, passHash: "none", role: "doctor", status: "active", license: "DEMO", demo: true })!);
    const vote = (item: string, version: string, who: string, verdict: string, comment = "") => run("INSERT INTO reviews VALUES (?,?,?,?,?,?)", item, version, who, verdict, comment, Date.now());
    for (const i of REVIEW_ITEMS) {
      vote(i.id, versionOf(i), a.id, "approved");
      if (i.id === CHANGE) vote(i.id, versionOf(i), b.id, "changes", "ডেমো মন্তব্য: প্রথমবার ব্যবহারের আগে হাতে লাগিয়ে পরীক্ষার কথা যোগ করুন।");
      else if (!OPEN.includes(i.id)) vote(i.id, versionOf(i), b.id, "approved");
    }
    createUser({ login: "applicant@example.com", name: "ডা. ফারহানা (কাল্পনিক)", passHash: "none", role: "doctor", status: "pending", license: "DEMO-0001" });
    run("INSERT INTO settings VALUES ('showcase', '1')");
  });
}
