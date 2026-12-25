import { AccountStateSchema, type AccountState } from "@/contracts";
import { buildSchedule, toAnnounce, type AgentTask } from "@/core/agent/schedule";
import { planFromProfile } from "@/core/routine/builder";
import { applyDoctorChanges } from "@/core/routine/doctor";
import type { Profile } from "@/db/schema";
import type { Weather } from "@/contracts";
import { all, run } from "@/server/db";
import { getWeather } from "@/server/weather/service";
import { reconcile } from "@/server/payments/bkash";
import { sendPush, type PushMessage, type Sender, type Sub } from "./send";

/** The same day plan as in the app, built from the user's saved copy, in Bangladesh time. */
export function dueNow(s: AccountState, premium: boolean, weather: Weather | null, now: number): { day: string; due: AgentTask[] } {
  const bd = new Date(now + 6 * 3_600_000);
  const day = bd.toISOString().slice(0, 10);
  const nowMin = bd.getUTCHours() * 60 + bd.getUTCMinutes();
  const profile = { ...s.profile, createdAt: new Date(s.profile.createdAt), updatedAt: new Date(s.profile.updatedAt) } as Profile;
  const today = s.agent.today.day === day ? s.agent.today : null;
  const { tasks } = buildSchedule({
    plan: applyDoctorChanges(planFromProfile(profile), s.clinic.acceptedChanges), prefs: s.agent.prefs, weather, premium, day, nowMin,
    doneStepIds: s.ticks[day] ?? [], doneTaskIds: today?.doneTasks ?? [], moved: today?.moved ?? {}, custom: s.agent.custom, holdActives: s.hold,
  });
  // a task that came due long ago is not news: after downtime people must not get the whole morning at once
  return { day, due: toAnnounce(tasks, today?.notified ?? []).filter((t) => nowMin - t.at <= 15) };
}

const message = (due: AgentTask[]): PushMessage => due.length === 1
  ? { title: due[0].title, body: due[0].body, tag: `skinmap-${due[0].id}` }
  : { title: `এখন ${due.length.toLocaleString("bn-BD")}টি কাজ`, body: due.map((t) => t.title).join(", "), tag: `skinmap-${due[0].id}` };

interface Row { id: string; premium_until: number; data: string }

/** One pass over everyone who switched reminders on. Each task is announced at most once per time and day. */
export async function sendReminders(now = Date.now(), send: Sender = sendPush, weatherFor: (city: string) => Promise<Weather> = getWeather): Promise<number> {
  const rows = all<Row>("SELECT u.id, u.premium_until, s.data FROM users u JOIN user_state s ON s.user_id = u.id WHERE u.status = 'active' AND EXISTS (SELECT 1 FROM push_subs p WHERE p.user_id = u.id)");
  let sent = 0;
  for (const r of rows) {
    try {
      const s = AccountStateSchema.parse(JSON.parse(r.data));
      if (!s.agent.notifications) continue;
      const premium = r.premium_until > now;
      const { day, due } = dueNow(s, premium, premium ? await weatherFor(s.profile.cityId) : null, now);
      // claimed before sending: a crash loses one reminder instead of repeating it every minute
      const fresh = due.filter((t) => run("INSERT OR IGNORE INTO push_log VALUES (?,?,?)", r.id, day, `${t.id}@${t.at}`) === 1);
      if (!fresh.length) continue;
      const subs = all<Sub>("SELECT endpoint, p256dh, auth FROM push_subs WHERE user_id = ?", r.id);
      const results = await Promise.all(subs.map(async (sub) => {
        const res = await send(sub, message(fresh));
        if (res === "gone") run("DELETE FROM push_subs WHERE endpoint = ?", sub.endpoint);
        return res;
      }));
      if (results.includes("ok")) sent++;
    } catch (e) {
      console.error("[push] reminder skipped:", e instanceof Error ? e.name : "error"); // never log health data
    }
  }
  run("DELETE FROM push_log WHERE day < ?", new Date(now - 2 * 86_400_000).toISOString().slice(0, 10));
  return sent;
}

const g = globalThis as { __skinmapReminders?: NodeJS.Timeout };
/** Started once by instrumentation.ts. Runs inside the web server, so run one server process. */
export function startReminders() {
  if (g.__skinmapReminders) return;
  let busy = false;
  g.__skinmapReminders = setInterval(async () => {
    if (busy) return;
    busy = true;
    try { await sendReminders(); await reconcile(); } catch (e) { console.error("[push]", e instanceof Error ? e.message : e); } finally { busy = false; }
  }, 30_000);
  g.__skinmapReminders.unref();
}
