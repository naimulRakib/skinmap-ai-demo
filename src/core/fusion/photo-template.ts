import type { PhotoAnalysis, VisionResult } from "@/contracts";

const bn = (n: number) => n.toLocaleString("bn-BD");

/** Photo summary from the on-premise model's numbers only: used without consent for the cloud, without a key, or offline. */
export function localPhotoAnalysis(v: VisionResult): PhotoAnalysis {
  const findings: PhotoAnalysis["findings"] = [];
  const n = v.faceAcne?.count;
  if (n !== undefined && n > 0) {
    findings.push({
      type: "acne", region: "wholeFace", severity: n > 20 ? "marked" : n > 5 ? "moderate" : "mild", confidence: v.quality.ok ? "medium" : "low",
      noteBn: `ব্রণের মতো ${bn(n)}টি জায়গা চিহ্নিত হয়েছে।`,
    });
  }
  for (const r of v.regions) {
    if (r.confidence < 0.5) continue;
    if (r.shineIdx >= 0.15) findings.push({ type: "oily_shine", region: r.name, severity: r.shineIdx >= 0.3 ? "moderate" : "mild", confidence: "low", noteBn: "চকচকে ভাব দেখা যাচ্ছে, আলোর প্রতিফলনও হতে পারে।" });
    if (r.spotCount >= 5) findings.push({ type: "dark_spots", region: r.name, severity: r.spotCount >= 15 ? "moderate" : "mild", confidence: "low", noteBn: `${bn(r.spotCount)}টি গাঢ় দাগ দেখা যাচ্ছে।` });
  }
  const cached = v.mode === "cached";
  return {
    usable: v.quality.ok,
    summaryBn: cached
      ? "এটি জমা রাখা ডেমো ফলাফল, আপনার ছবির নয়। লোকাল বিশ্লেষণ সার্ভিস চালু করে আবার স্ক্যান করুন।"
      : findings.length ? "লোকাল মডেলের সংখ্যা থেকে তৈরি সারাংশ নিচে দেওয়া হলো।" : "লোকাল মডেল উল্লেখযোগ্য কিছু চিহ্নিত করেনি।",
    findings: findings.slice(0, 8),
    tipsBn: ["দিনে দুবার মৃদু ক্লিনজার ব্যবহার করুন, ঘষবেন না।", "প্রতিদিন সকালে সানস্ক্রিন লাগান, এতে দাগ গাঢ় হওয়া কমে।"],
    seeDermatologist: !cached && (n ?? 0) > 20,
    source: "local",
  };
}
