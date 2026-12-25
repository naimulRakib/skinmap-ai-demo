import Link from "next/link";
import type { ReactNode } from "react";

/** Labelling portal: full-width desktop layout in Bengali, outside the phone frame. */
export default function ExpertLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-surface text-navy-950">
      <header className="border-b border-surface-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 px-6 py-1">
          <span className="font-display font-bold">স্কিনম্যাপ লেবেলিং</span>
          <span className="text-xs text-slate-500">শুধু অনুমোদিত চর্মরোগ বিশেষজ্ঞদের জন্য</span>
          <Link href="/bn/home" className="ml-auto flex items-center text-sm text-teal-700">অ্যাপে ফিরুন</Link>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-6">{children}</main>
    </div>
  );
}
