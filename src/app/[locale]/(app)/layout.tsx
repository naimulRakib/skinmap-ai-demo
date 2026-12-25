"use client";

import { useEffect, useCallback, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { loadMe, startAutoSave, syncAccount } from "@/lib/account-sync";
import { useSession } from "@/store/session-store";
import { restoreLocalState } from "@/lib/restore-local";
import { repository } from "@/adapters/store/repository";
import { useAppStore } from "@/store/app-store";
import { TabBar } from "@/components/layout/TabBar";
import { DemoBadge } from "@/components/layout/DemoBadge";
import { PhoneFrame } from "@/components/layout/PhoneFrame";
import { useDemoStore } from "@/store/demo-store";
import { AgentRunner } from "@/components/agent/AgentRunner";
import { DemoDirector } from "@/components/demo-director/DemoDirector";
import { cn } from "@/lib/utils";

interface AppLayoutProps {
  children: React.ReactNode;
}

/**
 * App shell — wraps all (app) routes.
 * Provides:
 *   - Phone frame (desktop), full-screen (mobile)
 *   - Bottom tab bar
 *   - Demo badge (top-right, whenever the data is a demo persona's)
 *   - Demo Director (hidden, press D key or long-press logo to open)
 */
export default function AppLayout({ children }: AppLayoutProps) {
  const { showTalkingPoints, isDemoDirectorOpen, setDemoDirectorOpen } =
    useDemoStore();

  // demo tools would overwrite a real person's data
  const synthetic = useAppStore((s) => s.profile?.isSynthetic ?? false);
  const me = useSession((s) => s.me);
  const demo = !!me?.demo && me.user?.role !== "user" && (synthetic || !useAppStore.getState().profile);

  // Toggle Demo Director with D key
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (
        demo &&
        e.key === "d" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        !(document.activeElement instanceof HTMLInputElement) &&
        !(document.activeElement instanceof HTMLTextAreaElement)
      ) {
        setDemoDirectorOpen(!isDemoDirectorOpen);
      }
    },
    [demo, isDemoDirectorOpen, setDemoDirectorOpen]
  );

  // Demo data (routine, scans, check-ins) lives in memory, so a browser refresh empties it while the profile
  // survives in localStorage. Restore the ACTIVE persona once, before any page reads the repository
  // (child effects run before this one, so pages wait for `ready`).
  const [ready, setReady] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  const hasProfile = useAppStore((s) => s.profile !== null);
  useEffect(() => {
    if (ready && !hasProfile && !/\/(onboarding|login|account)$/.test(pathname)) router.replace("/bn/onboarding");
  }, [ready, hasProfile, pathname, router]);
  useEffect(() => {
    let live = true;
    (async () => {
      const profile = useAppStore.getState().profile;
      if (profile && !(await repository.getRoutinePlan())) {
        await (profile.isSynthetic ? repository.loadPersona(useDemoStore.getState().activePersonaId) : repository.loadOwn(profile));
        await restoreLocalState();
      }
      // a slow network must not hold up the app: the saved copy is applied when it comes
      const account = loadMe().then(syncAccount).catch(() => undefined);
      await Promise.race([account, new Promise((r) => setTimeout(r, 4000))]);
      if (live) setReady(true);
    })();
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => (ready ? startAutoSave() : undefined), [ready]);

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  return (
    <PhoneFrame showTalkingPoints={showTalkingPoints}>
      {/* App shell — full height, flex column */}
      <div className="relative flex flex-col h-full bg-surface">
        {/* Demo badge — top right, fixed position inside frame */}
        {synthetic && <div className="absolute top-4 right-4 z-40 pointer-events-none">
          <DemoBadge />
        </div>}

        {/* Main content — scrollable, with bottom padding for tab bar */}
        <main
          id="main-content"
          className={cn(
            "flex-1 overflow-y-auto scroll-no-bar",
            "pb-[84px]" // tab bar height + safe area
          )}
        >
          {ready ? children : null}
        </main>

        {ready && <AgentRunner />}

        {/* Bottom tab bar — fixed */}
        <TabBar />

        {/* Demo Director — hidden panel */}
        {isDemoDirectorOpen && (
          <DemoDirector onClose={() => setDemoDirectorOpen(false)} />
        )}
      </div>
    </PhoneFrame>
  );
}
