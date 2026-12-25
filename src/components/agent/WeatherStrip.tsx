import { Droplets, Sun, Thermometer } from "lucide-react";
import type { Weather } from "@/contracts";
import { bnTime } from "@/core/agent/time";
import { hourOf, peakUv, UV_BN, uvLevel, uvWindow } from "@/core/agent/weather";

const bn = (n: number) => Math.round(n).toLocaleString("bn-BD");

export function WeatherStrip({ weather, nowMin }: { weather: Weather; nowMin: number }) {
  const h = hourOf(weather, Math.floor(nowMin / 60));
  const peak = peakUv(weather);
  const strong = uvWindow(weather, 6);
  return (
    <div className="rounded-2xl bg-navy-950 p-4 text-white">
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1"><Sun size={12} aria-hidden /> এখন UV {bn(h.uv)} · {UV_BN[uvLevel(h.uv)]}</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1"><Thermometer size={12} aria-hidden /> {bn(h.tempC)}°সে</span>
        <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1"><Droplets size={12} aria-hidden /> আর্দ্রতা {bn(h.humidityPct)}%</span>
      </div>
      <p className="mt-2 text-sm leading-relaxed">
        আজ সর্বোচ্চ UV {bn(peak.uv)}, {bnTime(peak.hour * 60)}-এর দিকে।{" "}
        {strong ? `${bnTime(strong.from * 60)} থেকে ${bnTime(Math.min(1439, strong.to * 60))} রোদ এড়িয়ে চলুন।` : peak.uv >= 3 ? "সানস্ক্রিন লাগিয়ে বের হোন।" : "রোদ আজ মৃদু।"}
      </p>
      <p className="mt-1 text-[11px] text-white/60">{weather.source === "live" ? "লাইভ পূর্বাভাস · Open-Meteo" : "ডামি আবহাওয়া: এই মাসের গড় অনুমান, আসল পূর্বাভাস নয়"}</p>
    </div>
  );
}
