import { REGION_NAMES, regionPoints, type Pt } from "@/core/scan/regions";

/**
 * Draws region polygons on a canvas stacked over an `object-cover` video.
 * Landmarks are in unmirrored video space; the caller mirrors video + canvas with the same CSS transform.
 */
export function drawRegions(canvas: HTMLCanvasElement, pts: Pt[] | null, vw: number, vh: number, ok: boolean): void {
  const dpr = window.devicePixelRatio || 1;
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) {
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  if (!pts) return;

  const s = Math.max(cw / vw, ch / vh);
  const ox = (cw - vw * s) / 2, oy = (ch - vh * s) / 2;
  const rgb = ok ? "19,184,166" : "255,181,71";
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = `rgba(${rgb},0.95)`;
  ctx.fillStyle = `rgba(${rgb},0.22)`;
  for (const name of REGION_NAMES) {
    ctx.beginPath();
    regionPoints(pts, name).forEach((p, i) => {
      const x = p.x * vw * s + ox, y = p.y * vh * s + oy;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}
