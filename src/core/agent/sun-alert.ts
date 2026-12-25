import type { Weather } from "@/contracts";
import { bnTime } from "./time";
import { hourOf, peakUv, UV_BN, uvLevel, uvWindow } from "./weather";

export interface SunAlert { kind: "apply" | "reapply" | "peak"; uv: number; messageBn: string }

/**
 * The sun message for one hour of the day, or null when there is nothing to say. Pure rules, no AI: meant for an hourly
 * job, so the timing itself prevents repeats. One hour before UV 3 = apply, every 2 h after = reapply, before UV 8 = peak.
 */
export function sunAlert(w: Weather, hour: number): SunAlert | null {
  const win = uvWindow(w, 3);
  if (!win) return null;
  const first = Math.max(0, win.from - 1);
  const strong = uvWindow(w, 8);
  const next = hourOf(w, hour + 1).uv;
  const bn = (n: number) => Math.round(n).toLocaleString("bn-BD");
  const note = w.source === "dummy" ? " (আনুমানিক আবহাওয়া)" : "";
  if (strong && hour === strong.from - 1) {
    return { kind: "peak", uv: next, messageBn: `কড়া রোদ আসছে: ${bnTime(strong.from * 60)} থেকে রোদের তীব্রতা খুব বেশি, সর্বোচ্চ ${bn(peakUv(w).uv)}। ছায়ায় থাকুন, ছাতা বা টুপি নিন, সানস্ক্রিন আবার লাগান।${note}` };
  }
  if (hour === first) {
    return { kind: "apply", uv: next, messageBn: `বাইরে যাওয়ার ১৫ মিনিট আগে সানস্ক্রিন লাগান। একটু পর রোদের তীব্রতা ${bn(next)} (${UV_BN[uvLevel(next)]}) হবে।${note}` };
  }
  if (hour >= win.from && hour < win.to && (hour - first) % 2 === 0) {
    const uv = hourOf(w, hour).uv;
    return { kind: "reapply", uv, messageBn: `বাইরে থাকলে সানস্ক্রিন আবার লাগান। এখন রোদের তীব্রতা ${bn(uv)} (${UV_BN[uvLevel(uv)]})।${note}` };
  }
  return null;
}
