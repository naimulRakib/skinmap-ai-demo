"use client";

import { useRouter } from "next/navigation";
import { useDemoStore } from "@/store/demo-store";
import { clearDailyLogs } from "@/lib/clear-local";
import { repository } from "@/adapters/store/repository";

export function StartButton() {
  const router = useRouter();

  const handleStart = async () => {
    clearDailyLogs();
    useDemoStore.getState().setPersona("persona-a"); // otherwise a refresh would bring back the last persona
    await repository.loadPersona("persona-a");
    router.push("/bn/home");
  };

  return (
    <button
      onClick={handleStart}
      id="onboarding-get-started"
      className="block w-full text-sm font-medium text-teal-300 underline"
    >
      ডেমো দেখুন (নমুনা তথ্য)
    </button>
  );
}
