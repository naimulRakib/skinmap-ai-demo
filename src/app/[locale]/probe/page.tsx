import type { Metadata } from "next";
import { Anek_Bangla } from "next/font/google";
import { ProbePage } from "@/components/probe/ProbePage";

const anek = Anek_Bangla({ variable: "--font-anek", subsets: ["bengali", "latin"], axes: ["wdth"], display: "swap" });

export const metadata: Metadata = {
  title: { absolute: "ত্বকের প্রোব, 3D-তে: স্কিনম্যাপ" },
  description: "ত্বকের প্রোবটি মুখে কীভাবে কাজ করে, ভেতরে কী আছে আর কী মাপে।",
};

export default function Page() {
  return <div className={anek.variable}><ProbePage /></div>;
}
