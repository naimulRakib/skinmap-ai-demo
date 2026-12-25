import Link from "next/link";
import type { ReactNode } from "react";
import { StaffGate } from "@/components/account/StaffGate";
import { Stethoscope } from "lucide-react";

/** Doctor portal shell: desktop layout, outside the patient app's phone frame. */
export default function DoctorLayout({ children }: { children: ReactNode }) {
  return (
    <div lang="bn" className="min-h-screen bg-[#f6f7f9] text-[#191919]">
      <header className="sticky top-0 z-20 border-b border-black/10 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center gap-6 px-6 py-3">
          <Link href="/bn/doctor" className="flex items-center gap-2 font-semibold">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#13B8A6] text-white"><Stethoscope size={18} /></span>
            স্কিনম্যাপ ক্লিনিক
          </Link>
          <nav className="flex gap-4 [&>a]:flex [&>a]:items-center text-sm text-[#666666]">
            <Link href="/bn/doctor" className="hover:text-[#191919]">রোগী</Link>
            <Link href="/bn/doctor/review" className="hover:text-[#191919]">পরামর্শ যাচাই</Link>
            <Link href="/bn/doctor/api" className="hover:text-[#191919]">এপিআই</Link>
            <Link href="/bn/home" className="hover:text-[#191919]">রোগীর অ্যাপ</Link>
          </nav>
          <span className="ml-auto rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-900">
            সিদ্ধান্তে সহায়তা, রোগ নির্ণয় নয়
          </span>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-6"><StaffGate roles={["doctor", "admin"]} role="doctor">{children}</StaffGate></main>
    </div>
  );
}
