import { create } from "zustand";
import type { MeResponse } from "@/contracts";

/** Who is signed in, as the server says. Never persisted: null me = not asked yet or offline. */
export const useSession = create<{ me: MeResponse | null; setMe: (me: MeResponse | null) => void }>()((set) => ({ me: null, setMe: (me) => set({ me }) }));
