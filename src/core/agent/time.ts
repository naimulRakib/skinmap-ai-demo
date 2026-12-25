export const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
export const toHHMM = (min: number) => {
  const m = Math.min(1439, Math.max(0, Math.round(min)));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
};
export const minutesOf = (d: Date) => d.getHours() * 60 + d.getMinutes();

const bnDigits = (s: string) => s.replace(/\d/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]);

/** 13:05 -> "দুপুর ১:০৫" */
export function bnTime(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  const part = h < 4 ? "রাত" : h < 6 ? "ভোর" : h < 12 ? "সকাল" : h < 15 ? "দুপুর" : h < 18 ? "বিকাল" : h < 20 ? "সন্ধ্যা" : "রাত";
  return `${part} ${bnDigits(`${h % 12 || 12}:${String(m).padStart(2, "0")}`)}`;
}

// ড়/য় can be typed as one or two code points; NFC maps both to the same form
const nfc = (s: string) => s.normalize("NFC");
const PARTS = ["ভোর", "সকাল", "দুপুর", "বিকাল", "বিকেল", "সন্ধ্যা", "রাত"].map(nfc);

/** Finds a clock time in a Bengali sentence: "দুপুর ১টায়", "সকাল সাড়ে ৭টা", "21:30". Null when there is none or it is ambiguous. */
export function parseBnTime(text: string): number | null {
  const s = nfc(text).replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d)));
  const m = /(\d{1,2})(?::(\d{2})|\s*টা)/.exec(s);
  if (!m) return null;
  let h = Number(m[1]);
  let min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return null;
  const before = s.slice(Math.max(0, m.index - 16), m.index);
  const part = PARTS.map((p) => ({ p, at: before.lastIndexOf(p) })).filter((x) => x.at >= 0).sort((a, b) => b.at - a.at)[0]?.p;
  if (!part && !m[2]) return null; // "৭টায়" alone: morning or evening?
  if (part && h <= 12) {
    if (part === PARTS[0] || part === PARTS[1]) h = h % 12;
    else if (part === "রাত") h = h === 12 ? 0 : h < 5 ? h : h + 12;
    else if (!(part === "দুপুর" && h >= 11)) h = (h % 12) + 12;
  }
  if (before.includes(nfc("সাড়ে"))) min = 30;
  else if (before.includes(nfc("সোয়া"))) min = 15;
  else if (before.includes("পৌনে")) { h -= 1; min = 45; }
  const total = h * 60 + min;
  return total >= 0 && total < 1440 ? total : null;
}
