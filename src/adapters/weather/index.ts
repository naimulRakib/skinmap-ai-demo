import { WeatherSchema, type Weather } from "@/contracts";
import { dummyWeather } from "@/core/agent/weather";

/** Never throws: without the server, the labelled dummy forecast. */
export async function fetchWeather(cityId: string, forceOffline = false): Promise<Weather> {
  if (!forceOffline) {
    try {
      const res = await fetch(`/api/weather?city=${encodeURIComponent(cityId)}`);
      const p = WeatherSchema.safeParse(await res.json());
      if (p.success) return p.data;
    } catch { /* fall through */ }
  }
  return dummyWeather(cityId, new Date());
}
