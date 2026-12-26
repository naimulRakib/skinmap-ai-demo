import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AgentPrefs, CoachAction } from "@/contracts";
import type { CustomReminder } from "@/core/agent/schedule";
import { toMin } from "@/core/agent/time";

/** What happened today; replaced when the day changes. */
export interface AgentDay {
  day: string;
  doneTasks: string[];
  /** task id -> new minute of the day (snoozed / moved) */
  moved: Record<string, number>;
  /** "taskId@minute" already announced */
  notified: string[];
  /** today's plan text from the coach */
  plan: { text: string; source: "gemini" | "template" } | null;
}
export const emptyDay = (day: string): AgentDay => ({ day, doneTasks: [], moved: {}, notified: [], plan: null });
export const MAX_CUSTOM = 10;

/** A contributed training photo and the token that deletes it again. */
export interface Contribution { id: string; token: string; at: string }

interface AgentState {
  premium: boolean;
  prefs: AgentPrefs;
  notifications: boolean;
  custom: CustomReminder[];
  today: AgentDay;
  /** CLOUD_PHOTO_CONSENT version the user agreed to, or null */
  cloudPhotoConsent: string | null;
  contributorId: string | null;
  contributions: Contribution[];

  setPremium: (on: boolean) => void;
  setPrefs: (p: Partial<AgentPrefs>) => void;
  setNotifications: (on: boolean) => void;
  removeCustom: (id: string) => void;
  /** every write to today's log goes through here so a stale day can never leak into a new one */
  updateDay: (day: string, f: (d: AgentDay) => Partial<AgentDay>) => void;
  applyActions: (day: string, actions: CoachAction[]) => void;
  setCloudPhotoConsent: (v: string | null) => void;
  setContributorId: (id: string) => void;
  addContribution: (c: Contribution) => void;
  removeContribution: (id: string) => void;
  reset: () => void;
}

const initial = {
  premium: false,
  prefs: { wake: "07:00", leave: "09:00", sleep: "23:00", outdoor: true } as AgentPrefs,
  notifications: false,
  custom: [] as CustomReminder[],
  today: emptyDay(""),
  cloudPhotoConsent: null as string | null,
  contributorId: null as string | null,
  contributions: [] as Contribution[],
};

export const useAgentStore = create<AgentState>()(
  persist(
    (set, get) => ({
      ...initial,
      setPremium: (premium) => set({ premium }),
      setPrefs: (p) => set((s) => ({ prefs: { ...s.prefs, ...p } })),
      setNotifications: (notifications) => set({ notifications }),
      removeCustom: (id) => set((s) => ({ custom: s.custom.filter((c) => c.id !== id) })),
      updateDay: (day, f) => set((s) => {
        const d = s.today.day === day ? s.today : emptyDay(day);
        return { today: { ...d, ...f(d) } };
      }),
      applyActions: (day, actions) => {
        for (const a of actions) {
          if (a.type === "set_wake") get().setPrefs({ wake: a.time });
          else if (a.type === "set_leave") get().setPrefs({ leave: a.time });
          else if (a.type === "set_sleep") get().setPrefs({ sleep: a.time });
          else if (a.type === "set_outdoor") get().setPrefs({ outdoor: a.outdoor });
          else if (a.type === "move_task") get().updateDay(day, (d) => ({ moved: { ...d.moved, [a.taskId]: toMin(a.time) } }));
          else set((s) => ({ custom: [...s.custom, { id: crypto.randomUUID().slice(0, 8), time: a.time, text: a.text }].slice(-MAX_CUSTOM) }));
        }
      },
      setCloudPhotoConsent: (cloudPhotoConsent) => set({ cloudPhotoConsent }),
      setContributorId: (contributorId) => set({ contributorId }),
      addContribution: (c) => set((s) => ({ contributions: [...s.contributions, c] })),
      removeContribution: (id) => set((s) => ({ contributions: s.contributions.filter((c) => c.id !== id) })),
      // contribution tokens survive a demo reset: they are the only way to withdraw a photo
      reset: () => set((s) => ({ ...initial, contributorId: s.contributorId, contributions: s.contributions })),
    }),
    { name: "skinmap-agent-store" },
  ),
);
