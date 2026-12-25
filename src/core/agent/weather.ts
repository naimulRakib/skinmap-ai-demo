import type { Weather } from "@/contracts";

export type UvLevel = "low" | "moderate" | "high" | "very_high" | "extreme";
/** WHO UV index bands */
export function uvLevel(uv: number): UvLevel {
  return uv < 3 ? "low" : uv < 6 ? "moderate" : uv < 8 ? "high" : uv < 11 ? "very_high" : "extreme";
}
export const UV_BN: Record<UvLevel, string> = { low: "কম", moderate: "মাঝারি", high: "বেশি", very_high: "খুব বেশি", extreme: "চরম" };

export const hourOf = (w: Weather, hour: number) => w.hours[Math.min(23, Math.max(0, hour))];
export const peakUv = (w: Weather) => w.hours.reduce((a, b) => (b.uv > a.uv ? b : a));

/** First and last+1 hour with UV at or above `min`; null when the sun never gets that strong. */
export function uvWindow(w: Weather, min = 3): { from: number; to: number } | null {
  const hs = w.hours.filter((h) => h.uv >= min).map((h) => h.hour);
  return hs.length ? { from: hs[0], to: hs[hs.length - 1] + 1 } : null;
}

// rough monthly normals for Bangladesh (Jan..Dec): night low, day high, humidity, clear-sky noon UV
const LOW = [13, 16, 20, 24, 25, 26, 26, 26, 26, 24, 19, 15];
const HIGH = [25, 28, 32, 34, 34, 33, 32, 32, 32, 32, 30, 26];
const RH = [70, 64, 62, 70, 77, 83, 85, 84, 84, 79, 73, 72];
const UV = [6, 8, 10, 11, 11, 11, 11, 11, 10, 8, 6, 5];
const RAIN = [3, 5, 12, 30, 50, 65, 70, 65, 55, 30, 8, 3];

/** Deterministic stand-in used when the forecast cannot be fetched. */
export function dummyWeather(cityId: string, now: Date): Weather {
  const m = now.getMonth();
  const winter = m <= 1 || m >= 10;
  return {
    cityId, source: "dummy", fetchedAt: now.getTime(),
    sunrise: winter ? "06:35" : "05:30", sunset: winter ? "17:20" : "18:40",
    hours: Array.from({ length: 24 }, (_, hour) => {
      const warm = Math.max(0, Math.cos(((hour - 14) / 24) * 2 * Math.PI) * 0.5 + 0.5);
      const sun = Math.max(0, Math.cos(((hour - 12) / 12) * Math.PI));
      return {
        hour,
        tempC: Math.round((LOW[m] + (HIGH[m] - LOW[m]) * warm) * 10) / 10,
        humidityPct: Math.round(Math.min(98, RH[m] + 14 - 28 * warm)),
        uv: Math.round(UV[m] * sun ** 1.5 * 10) / 10,
        rainPct: RAIN[m],
      };
    }),
  };
}
