import type { CoachAction, CoachRequest, CoachResponse } from "@/contracts";
import { peakUv, uvLevel, UV_BN } from "./weather";
import { bnTime, parseBnTime, toHHMM, toMin } from "./time";

/** Rule-based coach: used without an API key, offline, or when Claude's reply is rejected. Understands a few Bengali commands. */
export function templateCoach(req: CoachRequest): Pick<CoachResponse, "text" | "actions"> {
  return req.message ? command(req.message) : { text: dayPlan(req), actions: [] };
}

function dayPlan(r: CoachRequest): string {
  const now = toMin(r.now);
  const open = r.tasks.filter((t) => t.status === "due" || t.status === "upcoming");
  const parts: string[] = [];
  if (r.weather) {
    const p = peakUv(r.weather);
    parts.push(`আজ UV সর্বোচ্চ ${Math.round(p.uv).toLocaleString("bn-BD")} (${UV_BN[uvLevel(p.uv)]}), ${bnTime(p.hour * 60)}-এর দিকে।`);
  }
  if (r.context.decision && r.context.decision.routineChange !== "none") parts.push("ত্বক এখন সংবেদনশীল, তাই শুধু মৃদু রুটিন চলবে।");
  else if (r.context.skin?.hydration?.level === "low") parts.push("আর্দ্রতা কম, ময়েশ্চারাইজার বাদ দেবেন না।");
  if (open.length) {
    const first = open[0];
    parts.push(`বাকি ${open.length.toLocaleString("bn-BD")}টি কাজ। ${toMin(first.time) <= now ? "এখন" : bnTime(toMin(first.time))}: ${first.title}।`);
  } else parts.push("আজকের সব কাজ শেষ। বিশ্রাম নিন।");
  return parts.join(" ");
}

const has = (msg: string, words: string[]) => words.some((w) => msg.includes(w.normalize("NFC")));

function command(raw: string): Pick<CoachResponse, "text" | "actions"> {
  const msg = raw.normalize("NFC");
  const at = parseBnTime(msg);
  const one = (text: string, a: CoachAction) => ({ text, actions: [a] });
  if (has(msg, ["বাসায় থাক", "বাইরে যাব না", "ঘরে থাক"])) return { text: "ঠিক আছে, আজ বাইরে যাওয়ার সময় বাদ দিলাম।", actions: [{ type: "set_leave", time: null }, { type: "set_outdoor", outdoor: false }] };
  if (at !== null) {
    const time = toHHMM(at), when = bnTime(at);
    if (has(msg, ["মনে কর", "মনে করি", "রিমাইন্ড"])) {
      const text = has(msg, ["সানস্ক্রিন"]) ? "সানস্ক্রিন লাগান" : has(msg, ["পানি"]) ? "পানি পান করুন" : has(msg, ["ময়েশ্চ"]) ? "ময়েশ্চারাইজার লাগান" : has(msg, ["ওষুধ"]) ? "চিকিৎসকের দেওয়া ওষুধের সময়" : "আপনার রিমাইন্ডার";
      return one(`${when} মনে করিয়ে দেব: ${text}।`, { type: "add_reminder", time, text });
    }
    if (has(msg, ["উঠ", "ঘুম থেকে", "জাগ"])) return one(`ওঠার সময় ${when} ধরে সকালের রুটিন সাজালাম।`, { type: "set_wake", time });
    if (has(msg, ["ঘুমা", "ঘুমো", "শুতে"])) return one(`ঘুমের সময় ${when} ধরে রাতের রুটিন সাজালাম।`, { type: "set_sleep", time });
    if (has(msg, ["বের হ", "বাইরে", "অফিস", "ক্লাস"])) return one(`${when} বের হবেন ধরে সকালের রুটিন সাজালাম।`, { type: "set_leave", time });
  }
  return { text: "এখন আমি সহজ নির্দেশ বুঝি। যেমন লিখুন: “দুপুর ১টায় সানস্ক্রিন মনে করিয়ে দাও” বা “কাল সকাল ৬টায় উঠব”।", actions: [] };
}
