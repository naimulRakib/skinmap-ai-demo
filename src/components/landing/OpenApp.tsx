"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { repository } from "@/adapters/store/repository";
import { loadMe } from "@/lib/account-sync";
import { clearDailyLogs } from "@/lib/clear-local";
import { restoreLocalState } from "@/lib/restore-local";
import { useAgentStore } from "@/store/agent-store";
import { useAppStore } from "@/store/app-store";
import { useDemoStore } from "@/store/demo-store";
import { UI, type Lang } from "./copy";

/**
 * In demo mode one press gives the presenter a ready sample person with premium on and the 90-second guide beside the phone.
 * A real person's data is never replaced: they go to their own home page, and a new visitor to the start page.
 */
export function OpenApp({ lang }: { lang: Lang }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const open = async () => {
    setBusy(true);
    const me = await loadMe();
    const profile = useAppStore.getState().profile;
    if (me?.user?.role === "user" || (profile && !profile.isSynthetic)) {
      if (profile && !profile.isSynthetic) { await repository.loadOwn(profile); await restoreLocalState(); }
      return router.push(profile && !profile.isSynthetic ? "/bn/home" : "/bn/onboarding");
    }
    if (!me?.demo) return router.push("/bn/onboarding");
    clearDailyLogs();
    useDemoStore.getState().resetDemo();
    await repository.loadPersona("persona-a");
    useAgentStore.getState().setPremium(true);
    useDemoStore.getState().startTour();
    router.push("/bn/scan");
  };
  return <button className="lp-cta" onClick={() => void open()} disabled={busy}>{UI[busy ? "opening" : "open"][lang]}</button>;
}
