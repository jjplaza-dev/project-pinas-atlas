#!/usr/bin/env node
// Phase 0: turn the raw mapsvg export into clean, app-ready assets.
//
//   node scripts/prep-svg.mjs [--force-labels]
//
// Input   data-src/philippines.raw.svg
// Output  public/map/philippines.svg   clean geometry only (viewBox, id, data-name, d)
//         src/data/provinces.json      id, name, PSGC code(s), bbox, area
//         src/data/labels.json         draft label anchors (NOT overwritten once it exists,
//                                      so hand edits are safe; pass --force-labels to rebuild)
//         preview/index.html           dev-only page to eyeball the map and label anchors
//
// No dependencies: Node 18+ only. Path `d` strings are copied byte-for-byte.

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parsePath, bboxOf, signedArea, pointInRings, polylabel, round2 } from "./lib/geometry.mjs";
import { PROVINCES, ID_RENAMES, MANUAL_LABEL_REVIEW } from "./lib/provinces-config.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = resolve(ROOT, "data-src/philippines.raw.svg");
const OUT_SVG = resolve(ROOT, "public/map/philippines.svg");
const OUT_PROVINCES = resolve(ROOT, "src/data/provinces.json");
const OUT_LABELS = resolve(ROOT, "src/data/labels.json");
const OUT_PREVIEW = resolve(ROOT, "preview/index.html");
const FORCE_LABELS = process.argv.includes("--force-labels");

const VIEWBOX = "0 0 702.39 1209.44";
const EXPECTED = 81;
const MULTI_ISLAND_THRESHOLD = 0.85; // largest island holds < 85% of area -> flag
const TINY_RADIUS = 4;               // inscribed radius (SVG units) below which a label cannot fit inside

const fail = (msg) => { console.error(`\n✖ ${msg}\n`); process.exit(1); };
const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const unesc = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// ---------------------------------------------------------------- 1. read
const raw = readFileSync(SRC, "utf8");
const pathTags = [...raw.matchAll(/<path\b([^>]*?)\/?>/g)].map((m) => m[1]);
if (pathTags.length !== EXPECTED) fail(`Expected ${EXPECTED} <path> elements, found ${pathTags.length}.`);

const attr = (s, name) => {
  const m = s.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`));
  return m ? m[1] : null;
};

const entries = pathTags.map((tag, i) => {
  const rawId = attr(tag, "id");
  const title = attr(tag, "title");
  const d = attr(tag, "d");
  if (!rawId || !d) fail(`Path #${i + 1} is missing id or d.`);
  const id = ID_RENAMES[rawId] ?? rawId;
  return { rawId, id, svgTitle: title ? unesc(title) : null, d };
});

// ---------------------------------------------------------------- 2. validate ids
const seen = new Set();
for (const e of entries) {
  if (!/^PH-[A-Z]{3}$/.test(e.id)) fail(`Bad id "${e.rawId}" -> "${e.id}" (expected PH-XXX).`);
  if (seen.has(e.id)) fail(`Duplicate id ${e.id}.`);
  seen.add(e.id);
  if (!PROVINCES[e.id]) fail(`id ${e.id} is in the SVG but missing from provinces-config.mjs.`);
}
for (const id of Object.keys(PROVINCES)) {
  if (!seen.has(id)) fail(`id ${id} is in provinces-config.mjs but missing from the SVG.`);
}
entries.sort((a, b) => a.id.localeCompare(b.id));

// ---------------------------------------------------------------- 3. geometry
const provinces = [];
const labels = [];
let global = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };

for (const e of entries) {
  const rings = parsePath(e.d);
  if (!rings.length) fail(`${e.id}: no rings parsed.`);

  // Classify rings as outer or hole by containment depth (even-odd).
  const meta = rings.map((ring, i) => {
    const [px, py] = ring[0];
    const others = rings.filter((_, j) => j !== i);
    // test an interior-ish vertex: nudge toward the ring centroid to avoid shared-edge ties
    const cx = ring.reduce((s, p) => s + p[0], 0) / ring.length;
    const cy = ring.reduce((s, p) => s + p[1], 0) / ring.length;
    const tx = px + (cx - px) * 0.01, ty = py + (cy - py) * 0.01;
    const depth = others.filter((o) => pointInRings(tx, ty, [o])).length;
    return { ring, area: Math.abs(signedArea(ring)), hole: depth % 2 === 1 };
  });

  const outers = meta.filter((m) => !m.hole);
  const holes = meta.filter((m) => m.hole);
  if (!outers.length) fail(`${e.id}: no outer ring.`);
  const outerArea = outers.reduce((s, m) => s + m.area, 0);
  const area = outerArea - holes.reduce((s, m) => s + m.area, 0);
  outers.sort((a, b) => b.area - a.area);
  const main = outers[0];

  const bb = bboxOf(rings);
  global = {
    minX: Math.min(global.minX, bb.minX), minY: Math.min(global.minY, bb.minY),
    maxX: Math.max(global.maxX, bb.maxX), maxY: Math.max(global.maxY, bb.maxY),
  };

  const cfg = PROVINCES[e.id];
  const record = {
    id: e.id,
    name: cfg.name,
    psgc: cfg.psgc,
    ...(cfg.psgcMembers ? { psgcMembers: cfg.psgcMembers } : {}),
    bbox: {
      x: round2(bb.minX), y: round2(bb.minY),
      width: round2(bb.maxX - bb.minX), height: round2(bb.maxY - bb.minY),
    },
    area: Math.round(area),
    islands: outers.length,
    ...(holes.length ? { holes: holes.length } : {}),
    ...(e.svgTitle && e.svgTitle !== cfg.name ? { svgTitle: e.svgTitle } : {}),
    ...(cfg.notes ? { notes: cfg.notes } : {}),
  };
  provinces.push(record);

  // Label anchor on the largest island, treating holes that sit inside it.
  const insideMain = holes.filter((h) => pointInRings(h.ring[0][0], h.ring[0][1], [main.ring])).map((h) => h.ring);
  const pole = polylabel([main.ring, ...insideMain]);

  const reasons = [];
  if (MANUAL_LABEL_REVIEW[e.id]) reasons.push(MANUAL_LABEL_REVIEW[e.id]);
  const share = main.area / outerArea;
  if (outers.length > 1 && share < MULTI_ISLAND_THRESHOLD && !MANUAL_LABEL_REVIEW[e.id]) {
    reasons.push(`Multi-island: largest island holds ${Math.round(share * 100)}% of the area (${outers.length} islands).`);
  }
  if (pole.r < TINY_RADIUS) {
    reasons.push(`Tiny: label cannot fit inside (inscribed radius ${round2(pole.r)}). Needs an offset or leader at high zoom.`);
  }

  labels.push({
    id: e.id,
    name: cfg.name,
    x: round2(pole.x),
    y: round2(pole.y),
    r: round2(pole.r),
    source: "auto",
    needsReview: reasons.length > 0,
    ...(reasons.length ? { reviewReasons: reasons } : {}),
  });
}

// ---------------------------------------------------------------- 4. write svg
const body = entries
  .map((e) => `  <path id="${e.id}" data-name="${esc(PROVINCES[e.id].name)}" d="${e.d}"/>`)
  .join("\n");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX}">\n${body}\n</svg>\n`;

for (const bad of ["mapsvg", "rdf", "metadata", "<defs", " title=", " width=", " height="]) {
  if (svg.includes(bad)) fail(`Output SVG still contains "${bad.trim()}".`);
}

for (const f of [OUT_SVG, OUT_PROVINCES, OUT_LABELS, OUT_PREVIEW]) mkdirSync(dirname(f), { recursive: true });
writeFileSync(OUT_SVG, svg);
writeFileSync(OUT_PROVINCES, JSON.stringify(provinces, null, 2) + "\n");

let labelsWritten = true;
if (existsSync(OUT_LABELS) && !FORCE_LABELS) labelsWritten = false;
else writeFileSync(OUT_LABELS, JSON.stringify(labels, null, 2) + "\n");

// ---------------------------------------------------------------- 5. preview page
const labelData = labelsWritten ? labels : JSON.parse(readFileSync(OUT_LABELS, "utf8"));
const preview = `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Phase 0 preview</title>
<style>
  body{margin:0;font:14px system-ui,sans-serif;display:flex;gap:16px;padding:16px;background:#f6f7f9;color:#111}
  #wrap{flex:1;max-width:560px}
  svg{width:100%;height:auto;background:#dfe9f3;border:1px solid #c8d0d9}
  svg path{fill:#f2f0ea;stroke:#6b7280;stroke-width:.6;vector-effect:non-scaling-stroke}
  svg path:hover{fill:#ffd98a}
  .dot{fill:#16a34a;stroke:#fff;stroke-width:.8}
  .dot.review{fill:#dc2626}
  aside{width:300px;position:sticky;top:16px;align-self:flex-start}
  #name{font-weight:600;font-size:16px;min-height:1.4em}
  .legend span{display:inline-block;width:10px;height:10px;border-radius:50%;margin-right:6px}
  ul{padding-left:18px;max-height:60vh;overflow:auto}
</style></head><body>
<div id="wrap">${svg.replace("<svg ", '<svg id="map" ')
  .replace("</svg>", labelData.map((l) => `<circle class="dot${l.needsReview ? " review" : ""}" cx="${l.x}" cy="${l.y}" r="4"><title>${esc(l.name)}</title></circle>`).join("") + "</svg>")}</div>
<aside>
  <div id="name">Hover a province</div>
  <p class="legend"><span style="background:#16a34a"></span>label anchor OK<br><span style="background:#dc2626"></span>needs manual review (${labelData.filter((l) => l.needsReview).length})</p>
  <ul>${labelData.filter((l) => l.needsReview).map((l) => `<li><b>${esc(l.name)}</b>: ${esc((l.reviewReasons || []).join(" "))}</li>`).join("")}</ul>
</aside>
<script>
  const n=document.getElementById('name');
  document.querySelectorAll('#map path').forEach(p=>{
    p.addEventListener('mouseenter',()=>n.textContent=p.dataset.name+'  ('+p.id+')');
  });
</script>
</body></html>
`;
writeFileSync(OUT_PREVIEW, preview);

// ---------------------------------------------------------------- 6. self-check
const out = readFileSync(OUT_SVG, "utf8");
const outPaths = [...out.matchAll(/<path id="([^"]+)" data-name="([^"]*)" d="([^"]*)"\/>/g)];
if (outPaths.length !== EXPECTED) fail(`Self-check: output has ${outPaths.length} paths, expected ${EXPECTED}.`);
const srcD = new Map(entries.map((e) => [e.id, e.d]));
for (const [, id, , d] of outPaths) if (srcD.get(id) !== d) fail(`Self-check: geometry of ${id} changed.`);
if (!out.includes(`viewBox="${VIEWBOX}"`)) fail("Self-check: viewBox missing.");

const review = labels.filter((l) => l.needsReview);
console.log(`✔ ${EXPECTED} provinces, geometry untouched, metadata stripped`);
console.log(`  PH_MG -> PH-MAG renamed: ${entries.some((e) => e.rawId === "PH_MG") ? "yes" : "no"}`);
console.log(`  source extent: x ${round2(global.minX)}..${round2(global.maxX)}, y ${round2(global.minY)}..${round2(global.maxY)}  (viewBox ${VIEWBOX})`);
console.log(`  svg      -> ${OUT_SVG.replace(ROOT + "/", "")}`);
console.log(`  provinces-> ${OUT_PROVINCES.replace(ROOT + "/", "")}`);
console.log(labelsWritten
  ? `  labels   -> ${OUT_LABELS.replace(ROOT + "/", "")}  (${review.length} flagged for manual review)`
  : `  labels   -> kept existing ${OUT_LABELS.replace(ROOT + "/", "")} (hand edits preserved; use --force-labels to rebuild)`);
console.log(`  preview  -> ${OUT_PREVIEW.replace(ROOT + "/", "")}`);
