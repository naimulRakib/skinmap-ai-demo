import { sunAlert } from "@/core/agent/sun-alert";
import { json, staff } from "@/server/clinic/http";
import { getWeather } from "@/server/weather/service";

export const runtime = "nodejs";

/** GET /api/automation/sun?city=dhaka[&hour=11] : what to tell people in this city this hour (Bangladesh time) */
export async function GET(req: Request) {
  const who = staff(req);
  if (who instanceof Response) return who;
  const q = new URL(req.url).searchParams;
  const hour = q.has("hour") ? Number(q.get("hour")) : (new Date().getUTCHours() + 6) % 24;
  if (!q.get("hour")?.trim() && q.has("hour") || !Number.isInteger(hour) || hour < 0 || hour > 23) return json({ error: "bad_request", detail: "hour must be 0-23" }, 400);
  const w = await getWeather(q.get("city") ?? "dhaka");
  const alert = sunAlert(w, hour);
  return json({ notify: !!alert, city: w.cityId, hour, weather: w.source, ...alert });
}
