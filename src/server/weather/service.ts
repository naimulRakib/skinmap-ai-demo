import { z } from "zod";
import { WeatherSchema, type Weather } from "@/contracts";
import { dummyWeather } from "@/core/agent/weather";
import { BANGLADESH_CITIES } from "@/lib/constants";

/**
 * Hourly forecast + UV from Open-Meteo (no key; free tier is for non-commercial use). Only the coordinates of the
 * chosen CITY are sent, never the user's own position. Any failure gives the labelled dummy forecast.
 */
const TTL_MS = 30 * 60_000;
const cache = new Map<string, Weather>();

const n24 = z.array(z.number().nullable()).length(24);
const UpstreamSchema = z.object({
  hourly: z.object({ temperature_2m: n24, relative_humidity_2m: n24, uv_index: n24, precipitation_probability: n24 }),
  daily: z.object({ sunrise: z.array(z.string()).min(1), sunset: z.array(z.string()).min(1) }),
});

/** Calendar date in Dhaka, so a cached forecast is never reused after midnight. */
const dhakaDay = (t: number) => new Date(t + 6 * 3_600_000).toISOString().slice(0, 10);

export async function getWeather(cityId: string, fetchFn: typeof fetch = fetch): Promise<Weather> {
  const city = BANGLADESH_CITIES.find((c) => c.id === cityId) ?? BANGLADESH_CITIES[0];
  const now = Date.now();
  const hit = cache.get(city.id);
  if (hit && now - hit.fetchedAt < TTL_MS && dhakaDay(now) === dhakaDay(hit.fetchedAt)) return hit;
  if (process.env.DEMO_FORCE_OFFLINE === "true") return dummyWeather(city.id, new Date());

  const q = new URLSearchParams({
    latitude: String(city.lat), longitude: String(city.lon), timezone: "Asia/Dhaka", forecast_days: "1",
    hourly: "temperature_2m,relative_humidity_2m,uv_index,precipitation_probability", daily: "sunrise,sunset",
  });
  try {
    const res = await fetchFn(`https://api.open-meteo.com/v1/forecast?${q}`, { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return dummyWeather(city.id, new Date());
    const u = UpstreamSchema.parse(await res.json());
    const w = WeatherSchema.parse({
      cityId: city.id, source: "live", fetchedAt: now,
      sunrise: u.daily.sunrise[0].slice(11, 16), sunset: u.daily.sunset[0].slice(11, 16),
      hours: Array.from({ length: 24 }, (_, hour) => ({
        hour,
        tempC: z.number().parse(u.hourly.temperature_2m[hour]),
        humidityPct: z.number().parse(u.hourly.relative_humidity_2m[hour]),
        uv: Math.max(0, z.number().parse(u.hourly.uv_index[hour])),
        rainPct: u.hourly.precipitation_probability[hour] ?? 0,
      })),
    });
    cache.set(city.id, w);
    return w;
  } catch {
    return dummyWeather(city.id, new Date());
  }
}
export const clearWeatherCache = () => cache.clear();
