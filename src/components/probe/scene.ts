import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { bnDigits as bn } from "@/lib/format-bn";
import { READINGS, ZONE_NAMES, type SceneId, type SignalId, type ZoneId } from "./copy";
import zones from "./zones.json";

/**
 * The 3D side of /bn/probe. One unit is one centimetre, so the probe and the head have their real proportions.
 * Parts and sizes follow firmware/esp32-probe/README.md: change both together.
 */
export interface ProbeScene {
  show: (s: SceneId) => void;
  zone: (z: ZoneId) => void;
  signal: (s: SignalId) => void;
  dispose: () => void;
}

const C = { bark: 0x47291a, skin: 0x5c3924, lip: 0x4a1f1a, shell: 0xf4f1ec, turmeric: 0xf2b01e, leaf: 0x0b6e64, dark: 0x1c2126, gold: 0xd9a441, water: 0x2f8fd0, harm: 0xc7352a, sky: 0xe6eeec };
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const Z = v3(0, 0, 1);
const smooth = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
const frac = (x: number) => x - Math.floor(x);

type Mat = THREE.MeshPhysicalMaterialParameters;
const mat = (color: number, o: Mat = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, ...o });
function mesh(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
/** cylinder along z, starting at z0 */
const rod = (r: number, len: number, z0: number, m: THREE.Material, x = 0, y = 0, r2 = r, open = false) =>
  mesh(new THREE.CylinderGeometry(r2, r, len, 48, 1, open).rotateX(Math.PI / 2), m, x, y, z0 + len / 2);
const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, r = 0.04) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), m, x, y, z);

/* ── the probe: touches the skin at z = 0, the handle runs along +z ─────────────────────────── */
interface Part { group: THREE.Group; out: THREE.Vector3; anchor: THREE.Vector3; label: string }

function buildProbe() {
  const root = new THREE.Group(), parts: Part[] = [];
  const part = (label: string, out: [number, number, number], anchor: [number, number, number], ...m: THREE.Object3D[]) => {
    const group = new THREE.Group();
    group.add(...m);
    root.add(group);
    parts.push({ group, out: v3(...out), anchor: v3(...anchor), label });
  };
  const shell = mat(C.shell, { roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.35, side: THREE.DoubleSide });
  const black = mat(C.dark, { roughness: 0.65 }), blackIn = mat(0x0c0e10, { roughness: 0.9, side: THREE.DoubleSide });
  const gold = mat(C.gold, { metalness: 0.9, roughness: 0.28 }), steel = mat(0xc9ced2, { metalness: 0.95, roughness: 0.25 });
  const board = mat(0x0f5147, { roughness: 0.55 }), glass = mat(0xbfe3ea, { transparent: true, opacity: 0.42, roughness: 0.05, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false });

  // contact plate with four openings and the comb electrode
  const face = new THREE.Shape().absarc(0, 0, 1.86, 0, Math.PI * 2);
  for (const [x, y, r] of [[0, 0.98, 0.62], [-1.12, -0.12, 0.42], [1.12, -0.12, 0.42], [0, -1.2, 0.33]]) face.holes.push(new THREE.Path().absarc(x, y, r, 0, Math.PI * 2, true));
  const plate = mesh(new THREE.ExtrudeGeometry(face, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 64 }), mat(0x2a3238, { roughness: 0.42 }), 0, 0, 0.03);
  const comb: THREE.Object3D[] = [];
  for (let i = 0; i < 7; i++) comb.push(box(0.05, 0.62, 0.04, gold, -0.42 + i * 0.14, -0.34 + (i % 2 ? 0.05 : -0.05), 0, 0.015));
  comb.push(box(0.96, 0.05, 0.04, gold, 0, 0.02, 0, 0.015), box(0.96, 0.05, 0.04, gold, 0, -0.7, 0, 0.015));
  part("plate", [0, 0, -7], [0, 1.86, 0.1], plate, ...comb);

  part("tewl", [0, 1.6, -3.4], [0, 1.6, 0.6], rod(0.6, 1, 0.05, glass, 0, 0.98, 0.6, true), rod(0.62, 0.08, 1.05, black, 0, 0.98), box(0.34, 0.34, 0.12, black, 0, 0.98, 0.97), box(0.2, 0.2, 0.05, steel, 0, 0.98, 0.89, 0.02), mesh(new THREE.TorusGeometry(0.62, 0.05, 12, 48), mat(C.turmeric), 0, 0.98, 0.06));
  part("light", [-0.7, -1, -4.2], [-1.12, -0.54, 0.6], rod(0.42, 1.25, 0.05, blackIn, -1.12, -0.12, 0.42, true), rod(0.42, 0.06, 1.3, black, -1.12, -0.12), box(0.34, 0.34, 0.1, mat(0x3a2f6b, { roughness: 0.2, clearcoat: 1 }), -1.02, -0.2, 1.24), mesh(new THREE.SphereGeometry(0.1, 24, 16), mat(0xffffff, { emissive: 0xfff3d0, emissiveIntensity: 2.2 }), -1.3, 0.05, 1.2));
  part("ph", [-1, 2.6, 0.7], [1.12, 0.3, 1.2], rod(0.38, 2, 0.1, glass, 1.12, -0.12), rod(0.13, 1.7, 0.3, mat(0xb9bfc4, { metalness: 0.7, roughness: 0.3 }), 1.12, -0.12), rod(0.4, 0.5, 2.1, mat(0x24505a), 1.12, -0.12), mesh(new THREE.SphereGeometry(0.38, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).scale(1, 1, 0.25), glass, 1.12, -0.12, 0.1));
  part("ir", [0, -1.3, 0.6], [0, -1.55, 0.5], rod(0.31, 0.62, 0.06, steel, 0, -1.2), rod(0.36, 0.06, 0.66, steel, 0, -1.2), rod(0.17, 0.02, 0.05, mat(0x33191a, { roughness: 0.1, clearcoat: 1 }), 0, -1.2));

  const chips = (z: number, list: [number, number, number, number][]) => list.map(([x, dz, w, d]) => box(w, 0.1, d, black, x, 0.12, z + dz, 0.02));
  const can = mat(0xb8bec2, { metalness: 0.85, roughness: 0.35 });
  const pins = Array.from({ length: 22 }, (_, i) => [box(0.1, 0.16, 0.1, gold, -1.12, 0.12, 3.35 + i * 0.27, 0.01), box(0.1, 0.16, 0.1, gold, 1.12, 0.12, 3.35 + i * 0.27, 0.01)]).flat();
  part("brain", [0, 0, 5.6], [0, 0.4, 5], box(2.55, 0.14, 6.5, board, 0, 0, 6.3), box(1.75, 0.28, 1.9, can, 0, 0.2, 4.3), box(1.75, 0.05, 0.6, black, 0, 0.1, 3.4, 0.02), ...chips(6.4, [[-0.35, 0, 0.6, 0.6], [0.5, 0.4, 0.4, 0.5], [-0.4, 1, 0.5, 0.35]]), box(0.75, 0.3, 0.6, can, 0, 0.18, 9.3), ...pins);
  part("battery", [0, -2.2, 6.2], [0, -0.7, 9], box(2.2, 0.75, 5, mat(0x3d5a80, { roughness: 0.35, clearcoat: 0.4 }), 0, -0.7, 6.4, 0.18), box(2.22, 0.77, 0.4, mat(C.turmeric), 0, -0.7, 8.6, 0.1));

  // two halves of the housing
  const profile = [[1.92, 0.06], [2.06, 0.16], [2.08, 0.5], [2.08, 2.1], [2, 2.7], [1.82, 3.5], [1.68, 4.6], [1.62, 6.5], [1.66, 9.5], [1.62, 11.6], [1.42, 12.6], [1, 13.2], [0.45, 13.45], [0, 13.5]].map(([x, y]) => new THREE.Vector2(x, y));
  const smoothProfile = new THREE.SplineCurve(profile).getPoints(90).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  const half = (from: number) => mesh(new THREE.LatheGeometry(smoothProfile, 64, from, Math.PI).rotateX(Math.PI / 2), shell);
  const ring = (from: number) => { const g = new THREE.TorusGeometry(1.79, 0.06, 12, 64, Math.PI); return mesh(g.rotateZ(from), mat(C.turmeric, { roughness: 0.35 }), 0, 0, 3.75); };
  const vents = Array.from({ length: 5 }, (_, i) => box(0.7, 0.05, 0.09, black, 0, 1.62, 9.6 + i * 0.22, 0.02));
  const led = mesh(new THREE.SphereGeometry(0.11, 20, 12), mat(0x35d0b0, { emissive: 0x18b894, emissiveIntensity: 2 }), 0, 1.6, 7.7);
  part("shell", [0, 4, 5], [0, 1.66, 10], half(Math.PI / 2), ring(0), ...vents, mesh(new THREE.CapsuleGeometry(0.3, 0.6, 8, 24).rotateX(Math.PI / 2).scale(1, 0.4, 1), mat(C.leaf, { roughness: 0.4 }), 0, 1.63, 6.6), led);
  part("shell2", [0, -6.6, 5], [0, -1.6, 8], half(-Math.PI / 2), ring(Math.PI));
  return { root, parts, led };
}

/* ── one row of sensors on a block of skin, cut open ────────────────────────────────────────── */
const SIGNALS: Record<SignalId, { x: number; w: number }> = { light: { x: -2.45, w: 1.1 }, tewl: { x: -0.95, w: 1.2 }, hydration: { x: 0.6, w: 1.2 }, ph: { x: 1.85, w: 0.7 }, temp: { x: 2.8, w: 0.65 } };

function buildSkin() {
  const root = new THREE.Group();
  const wave = (x: number, a: number, f: number, p: number) => a * Math.sin(x * f + p) + a * 0.4 * Math.sin(x * f * 2.3 + p * 2);
  const edge = (y: number, a: number, f: number, p: number) => Array.from({ length: 121 }, (_, i) => { const x = -4.4 + (i / 120) * 8.8; return new THREE.Vector2(x, y + wave(x, a, f, p)); });
  const layers = [edge(0, 0.018, 9, 0), edge(-0.3, 0.025, 7, 1), edge(-1, 0.13, 4.2, 0.4), edge(-3, 0.1, 1.6, 2), edge(-3.8, 0, 1, 0)];
  const look: [number, Mat][] = [[0xc9966e, { roughness: 0.6 }], [0x8f5b3b, { roughness: 0.6 }], [0xd98f7c, { roughness: 0.7 }], [0xf0cf8e, { roughness: 0.55 }]];
  look.forEach(([color, o], i) => {
    const s = new THREE.Shape([...layers[i], ...[...layers[i + 1]].reverse()]);
    root.add(mesh(new THREE.ExtrudeGeometry(s, { depth: 3.4, bevelEnabled: false }), mat(color, o), 0, 0, -3.4));
  });
  const inst = (g: THREE.BufferGeometry, m: THREE.Material, list: [number, number, number, number, number, number][]) => {
    const o = new THREE.InstancedMesh(g, m, list.length), d = new THREE.Object3D();
    list.forEach(([x, y, z, sx, sy, sz], i) => { d.position.set(x, y, z); d.scale.set(sx, sy, sz); d.updateMatrix(); o.setMatrixAt(i, d.matrix); });
    root.add(o);
  };
  const ball = new THREE.SphereGeometry(1, 16, 10);
  // outer layer: flat dead cells like bricks; epidermis: living cells; its base: pigment cells; fat: round cells
  inst(ball, mat(0xe0b48c, { roughness: 0.7 }), Array.from({ length: 96 }, (_, i) => { const row = i % 3; return [-4.25 + Math.floor(i / 3) * 0.27 + row * 0.13, -0.07 - row * 0.085, 0, 0.125, 0.03, 0.03]; }));
  inst(ball, mat(0xa87150, { roughness: 0.7 }), Array.from({ length: 116 }, (_, i) => { const row = i % 4, x = -4.25 + Math.floor(i / 4) * 0.295 + (row % 2) * 0.14; return [x, -0.4 - row * 0.12, 0, 0.1, 0.05, 0.03]; }));
  inst(ball, mat(0x3a1e12, { roughness: 0.5 }), Array.from({ length: 27 }, (_, i) => { const x = -4.2 + i * 0.325; return [x, -0.93 + wave(x, 0.13, 4.2, 0.4), 0, 0.075, 0.055, 0.04]; }));
  inst(ball, mat(0xf7dfa8, { roughness: 0.5 }), Array.from({ length: 34 }, (_, i) => [-4.2 + Math.floor(i / 2) * 0.52 + (i % 2) * 0.25, -3.3 - (i % 2) * 0.28, -0.04, 0.23, 0.17, 0.1]));
  const vessel = (y: number, a: number, r: number, color: number) => {
    const p = Array.from({ length: 30 }, (_, i) => { const x = -4.4 + (i / 29) * 8.8; return v3(x, y + a * Math.sin(x * 1.9), 0.01); });
    root.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 160, r, 12), mat(color, { roughness: 0.35, clearcoat: 0.5 })));
  };
  vessel(-2.45, 0.16, 0.085, 0xb3261e); vessel(-2.7, 0.14, 0.085, 0x3f5fa8);
  for (let i = 0; i < 8; i++) { // capillary loops reaching up to the epidermis
    const x = -3.8 + i * 1.08, p = [v3(x, -2.4, 0.01), v3(x + 0.03, -1.6, 0.01), v3(x + 0.14, -1.28, 0.01), v3(x + 0.25, -1.6, 0.01), v3(x + 0.28, -2.6, 0.01)];
    root.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 40, 0.035, 8), mat(0xc23a30, { roughness: 0.4 })));
  }

  // the head of the probe, cut along its middle
  const cut = new THREE.Shape([[-3.35, 0.06], [-3, 0.06], [-3, 1.4], [-1.9, 1.4], [-1.9, 0.06], [-1.55, 0.06], [-1.55, 1.06], [-0.35, 1.06], [-0.35, 0.06], [2.47, 0.06], [2.47, 0.9], [3.13, 0.9], [3.13, 0.06], [3.45, 0.06], [3.45, 1.8], [-3.35, 1.8]].map(([x, y]) => new THREE.Vector2(x, y)));
  root.add(mesh(new THREE.ExtrudeGeometry(cut, { depth: 2, bevelEnabled: false }), mat(C.shell, { roughness: 0.4 }), 0, 0, -2.1), box(6.8, 1.74, 0.1, mat(0x39434a), 0.05, 0.93, -2.15));
  const black = mat(0x14171a, { roughness: 0.9 }), gold = mat(C.gold, { metalness: 0.9, roughness: 0.28 }), steel = mat(0xc9ced2, { metalness: 0.95, roughness: 0.25 });
  root.add(box(1.12, 0.05, 1.9, black, -2.45, 1.38, -1.1), box(0.04, 1.32, 1.9, black, -2.98, 0.72, -1.1, 0.01), box(0.04, 1.32, 1.9, black, -1.92, 0.72, -1.1, 0.01));
  root.add(mesh(new THREE.SphereGeometry(0.13, 24, 16), mat(0xffffff, { emissive: 0xfff1c9, emissiveIntensity: 2.4 }), -2.72, 1.28, -0.35), box(0.36, 0.12, 0.36, mat(0x4a3b8c, { clearcoat: 1, roughness: 0.2 }), -2.2, 1.3, -0.35));
  root.add(box(0.34, 0.12, 0.34, black, -0.95, 1, -0.35), box(0.2, 0.05, 0.2, steel, -0.95, 0.92, -0.35, 0.02));
  const fingers = [0.1, 0.35, 0.6, 0.85, 1.1];
  fingers.forEach((x) => root.add(box(0.1, 0.07, 1.6, gold, x, 0.045, -0.9, 0.02)));
  root.add(rod(0.3, 1.5, 0, mat(0xbfe3ea, { transparent: true, opacity: 0.6, roughness: 0.05, clearcoat: 1 })).rotateX(-Math.PI / 2).translateZ(0.8).translateY(0).translateX(0));
  const phRod = root.children[root.children.length - 1];
  phRod.position.set(1.85, 0.78, -0.1);
  root.add(mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.3, 16), mat(0xaab2b8, { metalness: 0.7, roughness: 0.3 }), 1.85, 0.85, 0.12));
  root.add(mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.36, 32), steel, 2.8, 0.7, -0.35), mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.02, 32), mat(0x3b1a1a, { clearcoat: 1 }), 2.8, 0.51, -0.35));

  /* what moves */
  const dots = (n: number, r: number, m: THREE.Material) => { const o = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 14, 10), m, n); o.frustumCulled = false; root.add(o); return o; };
  const glow = (color: number, o: Mat = {}) => mat(color, { emissive: color, emissiveIntensity: 0.55, roughness: 0.3, ...o });
  const water = dots(80, 0.062, mat(C.water, { roughness: 0.08, clearcoat: 1, emissive: 0x0d4f80, emissiveIntensity: 0.5 }));
  const photons = dots(70, 0.05, new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const ions = dots(36, 0.06, glow(C.turmeric));
  const charge = dots(24, 0.045, glow(0x17c0a4));
  const arcs = fingers.slice(1).map((x, i) => {
    const mid = (x + fingers[i]) / 2, curve = new THREE.EllipseCurve(mid, 0.02, 0.125, 0.24, Math.PI, Math.PI * 2);
    const line = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(curve.getPoints(24).map((p) => v3(p.x, p.y, 0.06))), 30, 0.014, 8), glow(0x17c0a4));
    line.castShadow = false; root.add(line); return { line, curve };
  });
  const heat = Array.from({ length: 4 }, () => { const o = mesh(new THREE.TorusGeometry(0.2, 0.022, 10, 30, Math.PI), glow(C.harm, { transparent: true }), 2.8, 0, 0); o.castShadow = false; root.add(o); return o; });
  const d = new THREE.Object3D(), tint = new THREE.Color();
  const place = (o: THREE.InstancedMesh, i: number, x: number, y: number, z: number, s: number) => { d.position.set(x, y, z); d.scale.setScalar(Math.max(0.0001, s)); d.updateMatrix(); o.setMatrixAt(i, d.matrix); };
  const SPECTRUM = [0x7a4dff, 0x3a7bff, 0x1fc98c, 0xf5d21f, 0xff8a1f, 0xff3b30];

  const tick = (t: number, on: SignalId) => {
    const rnd = (i: number) => frac(Math.sin(i * 127.1) * 43758.5);
    for (let i = 0; i < water.count; i++) {
      const p = frac(t * 0.17 + rnd(i)), side = rnd(i + 90) - 0.5, y = -2.3 + p * 3.15;
      const x = -0.95 + side * (y < 0 ? 1.5 - p * 0.45 : 1) + 0.05 * Math.sin(t * 2 + i);
      place(water, i, x, y, 0.03 + rnd(i + 40) * 0.07, on === "tewl" ? smooth(p * 8) * smooth((1 - p) * 9) * (y > 0 ? 0.75 : 1) : 0);
    }
    for (let i = 0; i < photons.count; i++) {
      const p = frac(t * 0.3 + rnd(i)), depth = i % 3 === 0 ? -0.9 : -1.5 - rnd(i + 9) * 1.1, c = SPECTRUM[i % 6], lost = i % 3 === 0;
      const bx = -2.72 + (rnd(i + 5) - 0.3) * 0.5, down = p < 0.5, q = down ? p * 2 : (p - 0.5) * 2;
      const x = down ? THREE.MathUtils.lerp(-2.72, bx, q) : THREE.MathUtils.lerp(bx, -2.2, q) + 0.1 * Math.sin(q * 9 + i) * (1 - q);
      const y = down ? THREE.MathUtils.lerp(1.2, depth, q) : THREE.MathUtils.lerp(depth, 1.22, q);
      place(photons, i, x, y, 0.08, on === "light" ? (lost && !down ? 1 - q * 5 : 1) : 0);
      photons.setColorAt(i, tint.set(down && y > -0.2 ? 0xffffff : c));
    }
    if (photons.instanceColor) photons.instanceColor.needsUpdate = true;
    for (let i = 0; i < ions.count; i++) {
      const p = frac(t * 0.22 + rnd(i)), x = 1.85 + (rnd(i + 3) - 0.5) * (1.3 - p * 0.85);
      place(ions, i, x, -0.34 + p * 0.4, 0.08 + 0.04 * Math.sin(t * 3 + i), on === "ph" ? smooth(p * 6) * smooth((1 - p) * 7) : 0);
    }
    for (let i = 0; i < charge.count; i++) {
      const a = arcs[i % arcs.length].curve.getPoint(frac(t * 0.6 * (i % 8 < 4 ? 1 : -1) + Math.floor(i / 4) / 6));
      place(charge, i, a.x, a.y, 0.08, on === "hydration" ? 1 : 0);
    }
    arcs.forEach(({ line }) => { line.visible = on === "hydration"; });
    heat.forEach((o, i) => {
      const p = frac(t * 0.42 + i / 4);
      o.visible = on === "temp"; o.position.y = -0.15 + p * 0.62; o.scale.setScalar(1.15 - p * 0.55);
      (o.material as THREE.MeshPhysicalMaterial).opacity = smooth(p * 5) * smooth((1 - p) * 5);
    });
    for (const o of [water, photons, ions, charge]) o.instanceMatrix.needsUpdate = true;
  };
  return { root, tick };
}

/* ── phone: a real canvas drawn in Bengali ──────────────────────────────────────────────────── */
function buildPhone(font: string) {
  const root = new THREE.Group(), cv = document.createElement("canvas");
  cv.width = 720; cv.height = 1480;
  const g = cv.getContext("2d")!, tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  root.add(box(7.4, 15, 0.8, mat(C.dark, { metalness: 0.4, roughness: 0.3, clearcoat: 1 }), 0, 0, 0, 0.38), mesh(new THREE.PlaneGeometry(6.9, 14.2), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), 0, 0, 0.41));
  const draw = (z: ZoneId, k: number) => {
    const r = READINGS[z];
    g.fillStyle = "#f8fafc"; g.fillRect(0, 0, 720, 1480);
    const text = (s: string, x: number, y: number, size: number, color: string, weight = 500, align: CanvasTextAlign = "left") => { g.font = `${weight} ${size}px ${font}`; g.fillStyle = color; g.textAlign = align; g.fillText(s, x, y); };
    text("স্কিনম্যাপ", 48, 108, 44, "#0b6e64", 700);
    text(ZONE_NAMES[z], 48, 226, 84, "#17202e", 700);
    text(k < 1 ? "মাপা হচ্ছে…" : "মাপা শেষ", 672, 226, 38, k < 1 ? "#8a6100" : "#0b6e64", 600, "right");
    r.rows.forEach(([name, value, digits, unit, high], i) => {
      const y = 290 + i * 172, bad = high && k >= 1;
      g.fillStyle = bad ? "#fde8e4" : "#ffffff"; g.beginPath(); g.roundRect(36, y, 648, 152, 28); g.fill();
      g.strokeStyle = bad ? "#e2897b" : "#d5dcdb"; g.lineWidth = 2; g.stroke();
      text(name, 68, y + 92, 42, "#55606f");
      text(`${bn((value * k).toFixed(digits))}${unit}`, 652, y + 98, 62, bad ? "#a8281e" : "#17202e", 700, "right");
    });
    g.fillStyle = k < 1 ? "#55606f" : r.alert ? "#a8281e" : "#0b6e64"; g.beginPath(); g.roundRect(36, 1172, 648, 250, 28); g.fill();
    (k < 1 ? ["প্রোব স্থির রাখুন"] : r.advice).forEach((l, i) => text(l, 72, 1258 + i * 66, 46, "#ffffff", 600));
    tex.needsUpdate = true;
  };
  return { root, draw };
}

async function loadHead() {
  const buf = await (await fetch("/models/head.bin")).arrayBuffer(), h = new DataView(buf);
  const n = h.getUint32(0, true), tris = h.getUint32(4, true), scale = h.getFloat32(8, true);
  const pos = Float32Array.from(new Int16Array(buf, 12, n * 3), (x) => x * scale);
  const nor = Float32Array.from(new Int8Array(buf, 12 + n * 6, n * 3), (x) => x / 127);
  const at = 12 + n * 9 + (n % 2), g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(new Uint16Array(buf, at, tris * 3), 1));
  // lips a little darker
  const skin = new THREE.Color(C.skin), lip = new THREE.Color(C.lip), c = new THREE.Color(), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const mouth = z > 3 ? 1 - Math.hypot(x / 2.75, (y + 4.35 - 0.05 * x * x) / 0.85) : 0;
    c.copy(skin).lerp(lip, smooth(mouth * 4) * 0.75);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const m = mat(0xffffff, { vertexColors: true, transparent: true, roughness: 0.6, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xd08a5a) });
  m.onBeforeCompile = (s) => { // the neck fades into the background, pixel by pixel
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying float vNeck;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvNeck = position.y;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vNeck;").replace("#include <opaque_fragment>", "diffuseColor.a *= smoothstep(-20.0, -13.0, vNeck);\n#include <opaque_fragment>");
  };
  return mesh(g, m);
}

/* camera for each scene: position, target, and how far the subject moves right to make room for the text */
const VIEW: Record<SceneId, { at: [number, number, number]; to: [number, number, number]; shift: number; tall: number }> = {
  face: { at: [-13, 5, 44], to: [3.6, -1, 2], shift: 0.13, tall: 1.75 },
  inside: { at: [-7, 8, 37], to: [3.1, 0.6, 0], shift: 0, tall: 2.3 },
  skin: { at: [-1.5, 3, 14.4], to: [0.35, -0.55, -0.6], shift: 0.13, tall: 2.1 },
  app: { at: [6, 2, 50], to: [7.2, -1, 2], shift: 0.13, tall: 2.2 },
};

export async function createProbeScene(host: HTMLElement, canvas: HTMLCanvasElement, labels: () => Map<string, HTMLElement>, onZone: (z: ZoneId) => void, calm: boolean): Promise<ProbeScene> {
  const font = getComputedStyle(host).fontFamily;
  const [head] = await Promise.all([loadHead(), document.fonts.load(`600 40px ${font}`, "মাপ")]);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const world = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), env = pm.fromScene(new RoomEnvironment(), 0.04);
  world.environment = env.texture; world.environmentIntensity = 0.55;
  const key = new THREE.DirectionalLight(0xfff2e2, 2.6);
  key.position.set(16, 22, 26); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 6; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.3;
  Object.assign(key.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 5, far: 80 });
  const rim = new THREE.DirectionalLight(0xbfe9e2, 0.9); rim.position.set(-20, 8, -14);
  world.add(key, rim);

  const probe = buildProbe(), skin = buildSkin(), phone = buildPhone(font);
  phone.root.position.set(19.5, -1.5, 3); phone.root.rotation.set(-0.04, -0.3, 0.02);
  world.add(head, probe.root, skin.root, phone.root);
  const halo = mesh(new THREE.TorusGeometry(2.45, 0.07, 12, 72), new THREE.MeshBasicMaterial({ color: C.turmeric, transparent: true }));
  halo.castShadow = false;
  const spots = Object.values(zones).map((z) => { const o = mesh(new THREE.TorusGeometry(0.6, 0.05, 10, 40), new THREE.MeshBasicMaterial({ color: 0xffdf94, transparent: true, opacity: 0.85 })); o.castShadow = false; o.position.fromArray(z.p).addScaledVector(v3(...(z.n as [number, number, number])), 0.12); o.quaternion.setFromUnitVectors(Z, v3(...(z.n as [number, number, number]))); return o; });
  const waves = Array.from({ length: 5 }, () => { const o = mesh(new THREE.TorusGeometry(0.75, 0.06, 10, 40), new THREE.MeshBasicMaterial({ color: C.leaf, transparent: true })); o.castShadow = false; return o; });
  world.add(halo, ...spots, ...waves);

  const cam = new THREE.PerspectiveCamera(30, 1, 0.5, 300), orbit = new OrbitControls(cam, canvas);
  Object.assign(orbit, { enablePan: false, enableDamping: true, dampingFactor: 0.08, enableZoom: false, rotateSpeed: 0.7, minPolarAngle: 0.5, maxPolarAngle: 2.1 });
  let now: SceneId = "face", since = 0, zoneId: ZoneId = "leftCheek", zoneAt = 0, picked = false, signal: SignalId = "tewl", w = 1, h = 1, drawn = "";
  const from = { at: v3(0, 0, 0), to: v3(0, 0, 0) }, goal = { at: v3(0, 0, 0), to: v3(0, 0, 0) };
  let move = 1, explode = 0, shift = 0;
  const pose = { p: v3(0, 0, 0), q: new THREE.Quaternion() }, aim = { p: v3(0, 0, 0), q: new THREE.Quaternion() };
  const start = performance.now(), clock = () => (performance.now() - start) / 1000;

  const aimAt = (z: ZoneId, gap: number) => {
    const n = v3(...(zones[z].n as [number, number, number]));
    aim.p.fromArray(zones[z].p).addScaledVector(n, gap); aim.q.setFromUnitVectors(Z, n);
  };
  const wide = () => w / h > 1.05;
  const setGoal = (s: SceneId) => {
    const v = VIEW[s]; goal.to.fromArray(v.to); goal.at.fromArray(v.at);
    if (!wide()) goal.at.sub(goal.to).multiplyScalar(v.tall * Math.max(1, 0.62 / (w / h) * 0.9)).add(goal.to);
  };
  const resize = () => {
    w = host.clientWidth; h = host.clientHeight;
    renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(w, h, false);
    cam.aspect = w / h; setGoal(now); cam.position.copy(goal.at); orbit.target.copy(goal.to); move = 1; cam.updateProjectionMatrix();
  };
  const show = (s: SceneId) => {
    const cutTo = (s === "skin") !== (now === "skin"); // the block of skin is a different world: no flight between them
    now = s; since = clock(); zoneAt = since; picked = false;
    from.at.copy(cam.position); from.to.copy(orbit.target); setGoal(s); move = 0;
    if (cutTo) { from.at.copy(goal.at).sub(goal.to).multiplyScalar(s === "skin" ? 1.45 : 0.8).add(goal.to); from.to.copy(goal.to); }
    if (s === "app") { zoneId = "leftCheek"; onZone(zoneId); }
    if (s === "face") zoneId = "leftCheek";
  };

  const tmp = v3(0, 0, 0), curve = new THREE.QuadraticBezierCurve3(v3(0, 0, 0), v3(0, 0, 0), v3(0, 0, 0));
  const sideways = new THREE.Quaternion().setFromUnitVectors(Z, v3(1, 0, 0));
  const label = (id: string, p: THREE.Vector3, on: boolean) => {
    const el = labels().get(id);
    if (!el) return;
    tmp.copy(p).project(cam);
    el.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px)`;
    el.style.opacity = on && tmp.z < 1 ? "1" : "0";
    el.style.visibility = on ? "visible" : "hidden";
  };
  let last = 0, raf = 0, dead = false;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const t = clock(), dt = Math.min(0.05, t - last), age = t - since; last = t;
    if (move < 1) {
      move = calm ? 1 : Math.min(1, move + dt / 1.5);
      const k = smooth(move);
      cam.position.lerpVectors(from.at, goal.at, k); orbit.target.lerpVectors(from.to, goal.to, k);
    }
    const micro = now === "skin", face = now === "face" || now === "app";
    head.visible = halo.visible = face; probe.root.visible = !micro; skin.root.visible = micro; phone.root.visible = now === "app";
    shift += ((wide() ? VIEW[now].shift : 0) - shift) * (move < 0.05 && micro ? 1 : Math.min(1, dt * 5));
    cam.setViewOffset(w, h, -shift * w, wide() ? 0 : h * 0.09, w, h);

    if (now === "app") {
      if (!picked && t - zoneAt > 3.6) { const order = Object.keys(READINGS) as ZoneId[]; zoneId = order[(order.indexOf(zoneId) + 1) % order.length]; zoneAt = t; onZone(zoneId); }
      const hop = Math.min(1, (t - zoneAt) / 0.9);
      aimAt(zoneId, -0.12 + 3 * Math.sin(Math.PI * hop) * (1 - hop * 0.3));
      const k = Math.round(smooth((t - zoneAt - 0.9) / 0.9) * 40) / 40, id = zoneId + k;
      if (id !== drawn) { phone.draw(zoneId, k); drawn = id; }
    } else if (now === "face") aimAt("leftCheek", calm ? -0.12 : -0.12 + 6 * (1 - smooth((age - 0.5) / 1.8)));
    else { aim.p.set(-4.5, 0.2, 0); aim.q.copy(sideways); }
    const ease = calm ? 1 : 1 - Math.exp(-dt * (now === "app" ? 9 : 5));
    pose.p.lerp(aim.p, ease); pose.q.slerp(aim.q, ease);
    probe.root.position.copy(pose.p); probe.root.quaternion.copy(pose.q);
    if (now === "inside" && !calm) probe.root.rotateZ(Math.sin(age * 0.35) * 0.22);
    explode += ((now === "inside" ? smooth((age - 0.7) / 1.8) : 0) - explode) * (calm ? 1 : Math.min(1, dt * 7));
    for (const p of probe.parts) p.group.position.copy(p.out).multiplyScalar(explode);

    const touching = face && pose.p.distanceTo(aim.p) < 0.6 && (now === "app" ? t - zoneAt > 0.8 : age > 2.2);
    halo.position.copy(aim.p); halo.quaternion.copy(aim.q);
    const beat = frac(t * 0.8); halo.scale.setScalar(1 + beat * 0.55);
    (halo.material as THREE.MeshBasicMaterial).opacity = touching ? (1 - beat) * 0.9 : 0;
    spots.forEach((o) => { o.visible = now === "app"; });
    (probe.led.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 1.2 + 1.2 * Math.sin(t * 5);
    probe.root.updateMatrixWorld(true);
    curve.v0.set(0, 0, 13.6).applyMatrix4(probe.root.matrixWorld); curve.v2.copy(phone.root.position).add(tmp.set(-4.2, 3, 0)); curve.v1.lerpVectors(curve.v0, curve.v2, 0.5).add(tmp.set(0, 4, 3));
    waves.forEach((o, i) => {
      o.visible = now === "app" && touching;
      const p = frac(t * 0.55 + i / 5); curve.getPoint(p, o.position); o.quaternion.setFromUnitVectors(Z, curve.getTangent(p, tmp)); o.scale.setScalar(0.5 + p * 0.7);
      (o.material as THREE.MeshBasicMaterial).opacity = smooth(p * 6) * smooth((1 - p) * 6);
    });
    if (micro) skin.tick(calm ? 1.7 : t, signal);
    orbit.update(); cam.updateMatrixWorld();

    for (const p of probe.parts) label(p.label, tmp.copy(p.anchor).applyMatrix4(p.group.matrixWorld).clone(), now === "inside" && explode > 0.85);
    (Object.keys(SIGNALS) as SignalId[]).forEach((s) => label(`sig-${s}`, v3(SIGNALS[s].x, 1.8, 0), micro && move > 0.7));
    [["sc", -0.15], ["epi", -0.65], ["dermis", -1.95], ["fat", -3.4]].forEach(([id, y]) => label(`layer-${id}`, v3(4.4, y as number, 0), micro && move > 0.7));
    renderer.render(world, cam);
  };

  const ro = new ResizeObserver(resize);
  resize(); ro.observe(host);
  aimAt("leftCheek", 6); pose.p.copy(aim.p); pose.q.copy(aim.q);
  phone.draw(zoneId, 0); renderer.compile(world, cam);
  const visible = () => { cancelAnimationFrame(raf); last = clock(); if (!document.hidden && !dead) frame(); };
  document.addEventListener("visibilitychange", visible);
  since = clock(); frame();
  return {
    show, zone: (z) => { zoneId = z; zoneAt = clock(); picked = true; }, signal: (s) => { signal = s; },
    dispose: () => {
      dead = true; cancelAnimationFrame(raf); ro.disconnect(); document.removeEventListener("visibilitychange", visible); orbit.dispose();
      world.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat()) { (m as THREE.MeshBasicMaterial).map?.dispose(); m.dispose(); } } });
      env.dispose(); pm.dispose(); renderer.dispose();
    },
  };
}
