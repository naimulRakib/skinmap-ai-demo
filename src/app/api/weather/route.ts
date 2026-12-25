import { getWeather } from "@/server/weather/service";

export const runtime = "nodejs";

/** GET /api/weather?city=dhaka : unknown cities fall back to Dhaka */
export async function GET(req: Request) {
  const city = new URL(req.url).searchParams.get("city") ?? "dhaka";
  return Response.json(await getWeather(city), { headers: { "cache-control": "no-store" } });
}
