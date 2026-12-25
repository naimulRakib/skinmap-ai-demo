import { Check, Crown, Minus } from "lucide-react";
import { PremiumAction } from "@/components/account/PremiumAction";
import { premiumPrice } from "@/server/payments/bkash";

const ROWS: [string, boolean][] = [
  ["সকাল ও রাতের রুটিন রিমাইন্ডার", true],
  ["ছবি ও সেন্সর বিশ্লেষণ", true],
  ["আবহাওয়া ও UV দেখা", true],
  ["প্রতিটি ধাপের আলাদা সময়, মাঝের অপেক্ষাসহ", false],
  ["রোদ দেখে সানস্ক্রিন আবার লাগানোর রিমাইন্ডার", false],
  ["কড়া রোদ ও গরমের আগাম সতর্কতা", false],
  ["প্রতিদিনের পরিকল্পনা লেখে এআই এজেন্ট", false],
  ["বাংলায় কথা বলে সময় বদলানো ও নতুন রিমাইন্ডার", false],
];

export const dynamic = "force-dynamic"; // the price comes from the server settings

export default function PremiumPage() {
  const price = Number(premiumPrice()).toLocaleString("bn-BD");
  return (
    <div className="p-6 pb-28">
      <header className="mb-5 mt-8 rounded-3xl bg-navy-950 p-6 text-white">
        <Crown className="mb-3 text-amber" size={32} aria-hidden />
        <h1 className="font-display text-2xl font-bold">প্রিমিয়াম স্কিন এজেন্ট</h1>
        <p className="mt-2 text-sm leading-relaxed text-white/80">আপনার দিন, রোদ আর ত্বকের অবস্থা মিলিয়ে সময়মতো মনে করিয়ে দেয়।</p>
      </header>

      <table className="mb-5 w-full overflow-hidden rounded-2xl bg-white text-sm">
        <thead><tr className="border-b border-surface-200 text-slate-500"><th className="p-3 text-left font-medium">সুবিধা</th><th className="p-3 font-medium">ফ্রি</th><th className="p-3 font-medium text-teal-700">প্রিমিয়াম</th></tr></thead>
        <tbody>
          {ROWS.map(([label, free]) => (
            <tr key={label} className="border-b border-surface-100 last:border-0">
              <td className="p-3 text-navy-950">{label}</td>
              <td className="p-3">{free ? <Check size={18} className="mx-auto text-teal-600" aria-label="আছে" /> : <Minus size={18} className="mx-auto text-slate-300" aria-label="নেই" />}</td>
              <td className="p-3"><Check size={18} className="mx-auto text-teal-600" aria-label="আছে" /></td>
            </tr>
          ))}
        </tbody>
      </table>

      <PremiumAction price={price} />
      <p className="mt-3 text-center text-xs leading-relaxed text-slate-600">ত্বকের নিরাপত্তার নিয়ম ফ্রি ও প্রিমিয়াম দুটোতেই সমান।</p>
    </div>
  );
}
