import { create } from "zustand";
import type { Weather } from "@/contracts";

/** Session only: a stored forecast would be yesterday's. */
export const useWeatherStore = create<{ weather: Weather | null; setWeather: (w: Weather) => void }>()((set) => ({
  weather: null,
  setWeather: (weather) => set({ weather }),
}));
