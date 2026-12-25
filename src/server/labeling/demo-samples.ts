import type { Lesion, LesionClass } from "@/contracts";

/** Drawn, obviously artificial faces so the labelling tool can be tried without anyone's photo. Never exported for training. */
export interface DemoSample { id: string; division: string; ageBand: string; aiLesions: Lesion[]; svg: string }

const TONES = ["#d9a77c", "#c08a5e", "#a8734a", "#8d5b3a", "#74482d", "#b67f55"];
const DIV = ["dhaka", "chattogram", "sylhet", "khulna", "rajshahi", "barishal"];
const AGE = ["18-24", "25-34", "18-24", "35-44", "25-34", "45+"];
const LOOK: Partial<Record<LesionClass, string>> = { comedone: "#3b2a20", papule: "#9c3f38", pustule: "#e9d9a6", nodule: "#7d2b2b", pih: "#4a2c1c" };
const W = 600, H = 760;

function rng(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}

export const DEMO_SAMPLES: DemoSample[] = TONES.map((tone, k) => {
  const r = rng(k * 7919 + 17);
  const kinds = Object.keys(LOOK) as LesionClass[];
  const marks: Lesion[] = Array.from({ length: 4 + k * 3 }, () => {
    const a = r() * 2 * Math.PI, d = 0.45 + r() * 0.45;
    const cls = kinds[Math.floor(r() * kinds.length)];
    return { x: 0.5 + Math.cos(a) * d * 0.33, y: 0.52 + Math.sin(a) * d * 0.36, r: cls === "nodule" ? 0.02 : cls === "comedone" ? 0.007 : 0.012, cls };
  });
  const dots = marks.map((m) => `<circle cx="${(m.x * W).toFixed(1)}" cy="${(m.y * H).toFixed(1)}" r="${(m.r * W).toFixed(1)}" fill="${LOOK[m.cls]}" opacity="0.8"/>`).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#dfe6ee"/><ellipse cx="300" cy="395" rx="215" ry="290" fill="${tone}"/><path d="M85 360Q95 80 300 80T515 360Q470 200 300 190T85 360Z" fill="#221a17"/>${[210, 390].map((x) => `<ellipse cx="${x}" cy="350" rx="34" ry="15" fill="#fff"/><circle cx="${x}" cy="350" r="12" fill="#2a1c14"/><path d="M${x - 42} 312q42-20 84 0" stroke="#221a17" stroke-width="9" fill="none"/>`).join("")}<path d="M300 370q-26 90 0 96q18 2 24-8" stroke="#00000040" stroke-width="5" fill="none"/><path d="M238 545q62 34 124 0q-62-22-124 0Z" fill="#8c4a42"/>${dots}<text x="300" y="742" text-anchor="middle" font-size="22" fill="#52606d">DEMO</text></svg>`;
  // the "AI" finds most marks and adds one mistake, so experts have something to correct
  const ai: Lesion[] = marks.filter((_, i) => i % 4 !== 3).map((m) => ({ ...m, r: Math.max(0.01, m.r), cls: "other" as const }));
  ai.push({ x: 0.5, y: 0.6, r: 0.012, cls: "other" });
  return { id: `demo-${k + 1}`, division: DIV[k], ageBand: AGE[k], aiLesions: ai, svg };
});
