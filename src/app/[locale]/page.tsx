import type { Metadata } from "next";
import { Anek_Bangla } from "next/font/google";
import { Landing } from "@/components/landing/Landing";

const anek = Anek_Bangla({ variable: "--font-anek", subsets: ["bengali", "latin"], axes: ["wdth"], display: "swap" });

export const metadata: Metadata = {
  title: { absolute: "স্কিনম্যাপ: বাংলাদেশের ত্বকের জন্য এআই" },
  description: "মুখের ছবি, ত্বকের সেন্সর আর আবহাওয়া মিলিয়ে বাংলায় দিনের যত্ন সাজায়, দরকারে ডাক্তারের কাছে পাঠায়।",
};

/** The public front page: the investor deck as slides. The app itself starts at /bn/onboarding. */
export default function LandingPage() {
  return <div className={anek.variable}><Landing /></div>;
}
