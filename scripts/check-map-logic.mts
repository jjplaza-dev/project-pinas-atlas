// Property checks for the pure pan/zoom and label logic. Run: node scripts/check-map-logic.mts
import { readFileSync } from "node:fs";
import {
  clampTransform, visibleExtent, padBounds, ZOOM_MIN, ZOOM_MAX, PAN_PADDING,
} from "@/components/map/zoom-math";
import { computeAppearZoom, LABEL_MIN_ZOOM, LABEL_HEIGHT_PX, LABEL_PAD_X_PX, LABEL_PAD_Y_PX } from "@/components/map/label-visibility";

let failed = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { failed++; console.error("✖", msg); } };

type Province = { id: string; area: number; bbox: { x: number; y: number; width: number; height: number } };
type Label = { id: string; name: string; text?: string; x: number; y: number };
type Input = { x: number; y: number; widthPx: number; priority: number; id: string };
const provinces: Province[] = JSON.parse(readFileSync("src/data/provinces.json", "utf8"));
const labels: Label[] = JSON.parse(readFileSync("src/data/labels.json", "utf8"));
const VB = { width: 702.39, height: 1209.44 };
let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
for (const p of provinces) { x0 = Math.min(x0, p.bbox.x); y0 = Math.min(y0, p.bbox.y); x1 = Math.max(x1, p.bbox.x + p.bbox.width); y1 = Math.max(y1, p.bbox.y + p.bbox.height); }
const bounds = padBounds({ x0, y0, x1, y1 });
console.log("content bounds", { x0, y0, x1, y1 }, "padding", PAN_PADDING);

// ---- 1. clamp: fuzz with wild transforms, many viewport shapes
const viewports = [[360, 640], [390, 844], [768, 1024], [1440, 900], [2560, 1300], [844, 390], [300, 1200]];
let rnd = 12345; const rand = () => (rnd = (rnd * 1664525 + 1013904223) % 4294967296) / 4294967296;
let cases = 0;
for (const [w, h] of viewports) {
  const { extent } = visibleExtent(w, h, VB);
  for (let n = 0; n < 5000; n++) {
    const t = { k: Math.exp((rand() - 0.5) * 8), x: (rand() - 0.5) * 20000, y: (rand() - 0.5) * 20000 };
    const c = clampTransform(t, extent, bounds);
    cases++;
    ok(c.k >= ZOOM_MIN - 1e-12 && c.k <= ZOOM_MAX + 1e-12, `scale out of range ${c.k}`);
    // visible window in user units under c
    const vx0 = (extent.x0 - c.x) / c.k, vx1 = (extent.x1 - c.x) / c.k;
    const vy0 = (extent.y0 - c.y) / c.k, vy1 = (extent.y1 - c.y) / c.k;
    const eps = 1e-6;
    // each axis: either the window sits inside the bounds, or (window larger) the bounds sit inside the window, centered
    const fitX = vx0 >= bounds.x0 - eps && vx1 <= bounds.x1 + eps;
    const fitY = vy0 >= bounds.y0 - eps && vy1 <= bounds.y1 + eps;
    const cenX = vx0 <= bounds.x0 + eps && vx1 >= bounds.x1 - eps && Math.abs((vx0 + vx1) / 2 - (bounds.x0 + bounds.x1) / 2) < 1e-6;
    const cenY = vy0 <= bounds.y0 + eps && vy1 >= bounds.y1 - eps && Math.abs((vy0 + vy1) / 2 - (bounds.y0 + bounds.y1) / 2) < 1e-6;
    ok(fitX || cenX, `x pan bound violated at ${w}x${h}`);
    ok(fitY || cenY, `y pan bound violated at ${w}x${h}`);
    // idempotent
    const c2 = clampTransform(c, extent, bounds);
    ok(Math.abs(c.x - c2.x) < 1e-6 && Math.abs(c.y - c2.y) < 1e-6 && Math.abs(c.k - c2.k) < 1e-9, "clamp not idempotent");
    // NaN / Infinity inputs
    const bad = clampTransform({ k: NaN, x: Infinity, y: -Infinity }, extent, bounds);
    ok([bad.k, bad.x, bad.y].every(Number.isFinite), "non-finite output");
  }
}
// identity at k=1 must be valid (no jump on load)
for (const [w, h] of viewports) {
  const { extent } = visibleExtent(w, h, VB);
  const c = clampTransform({ k: 1, x: 0, y: 0 }, extent, bounds);
  console.log(`  identity @${w}x${h} -> k=${c.k} x=${c.x.toFixed(2)} y=${c.y.toFixed(2)}`);
}
console.log(`clamp: ${cases} fuzz cases`);

// ---- 2. labels: no two labels that are both allowed at zoom k may overlap
const area = new Map<string, number>(provinces.map((p) => [p.id, p.area]));
const est = (name: string) => name.length * 12 * 0.58 + 4; // rough px width; real widths are measured in the browser
for (const [w, h] of [[360, 640], [1440, 900], [2560, 1300]]) {
  const { scale } = visibleExtent(w, h, VB);
  const input: Input[] = labels.map((l) => ({ x: l.x, y: l.y, widthPx: est(l.text ?? l.name), priority: area.get(l.id)!, id: l.id }));
  const appear = computeAppearZoom(input, scale);
  ok(appear.every((a) => a >= LABEL_MIN_ZOOM), "appear zoom below minimum");
  const never = labels.filter((_, i) => appear[i] > ZOOM_MAX).map((l) => l.name);
  const at = (k: number) => appear.filter((a) => a <= k).length;
  console.log(`labels @${w}x${h} (fit scale ${scale.toFixed(3)}): visible at 2.5x=${at(2.5)} 3x=${at(3)} 4x=${at(4)} 6x=${at(6)} 8x=${at(8)}; never by 8x: ${never.length ? never.join(", ") : "none"}`);
  for (const k of [2.5, 3, 4, 5, 6, 8]) {
    const vis = input.map((l, i) => ({ ...l, i })).filter((l) => appear[l.i] <= k);
    for (let a = 0; a < vis.length; a++) for (let b = a + 1; b < vis.length; b++) {
      const dx = Math.abs(vis[a].x - vis[b].x) * scale * k, dy = Math.abs(vis[a].y - vis[b].y) * scale * k;
      const overlap = dx < (vis[a].widthPx + vis[b].widthPx) / 2 + LABEL_PAD_X_PX && dy < LABEL_HEIGHT_PX + LABEL_PAD_Y_PX;
      ok(!overlap, `overlap at ${k}x (${w}x${h}): ${vis[a].id} / ${vis[b].id}`);
    }
  }
}
if (failed) { console.error(`\n${failed} failure(s)`); process.exit(1); }
console.log("✔ map logic checks passed");
