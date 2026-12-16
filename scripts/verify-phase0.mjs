#!/usr/bin/env node
// Independent checks for Phase 0 outputs. Run after prep-svg.mjs:
//   node scripts/verify-phase0.mjs
// Exits non-zero on any error. Warnings (flagged labels) do not fail the run.

import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parsePath, pointInRings } from "./lib/geometry.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(resolve(ROOT, p), "utf8");
const errors = [], warnings = [];
const err = (m) => errors.push(m);

// --- SVG
const svg = read("public/map/philippines.svg");
const root = svg.match(/<svg\b[^>]*>/)?.[0] ?? "";
if (!/viewBox="0 0 702\.39 1209\.44"/.test(root)) err("Root <svg> must have viewBox=\"0 0 702.39 1209.44\".");
if (/\s(width|height)=/.test(root)) err("Root <svg> must not have fixed width/height.");
for (const bad of ["mapsvg", "rdf", "<metadata", "<defs", " title=", " fill=", " style="]) {
  if (svg.includes(bad)) err(`SVG contains "${bad.trim()}" (must be geometry only).`);
}
const paths = [...svg.matchAll(/<path id="([^"]+)" data-name="([^"]+)" d="([^"]+)"\/>/g)];
const rawCount = (svg.match(/<path\b/g) || []).length;
if (rawCount !== 81) err(`SVG has ${rawCount} <path> elements, expected 81.`);
if (paths.length !== rawCount) err("Some <path> elements lack id, data-name or d.");
const ids = paths.map((p) => p[1]);
if (new Set(ids).size !== ids.length) err("Duplicate SVG ids.");
for (const id of ids) if (!/^PH-[A-Z]{3}$/.test(id)) err(`Bad id format: ${id}`);
if (ids.includes("PH_MG")) err("PH_MG still present.");
if (!ids.includes("PH-MAG")) err("PH-MAG missing.");
const geom = new Map(paths.map((p) => [p[1], parsePath(p[3])]));

// --- provinces.json
const provinces = JSON.parse(read("src/data/provinces.json"));
const pIds = provinces.map((p) => p.id);
if (provinces.length !== 81) err(`provinces.json has ${provinces.length} entries.`);
if (new Set(pIds).size !== pIds.length) err("provinces.json has duplicate ids.");
const sameSet = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
if (!sameSet(pIds, ids)) err("provinces.json ids differ from SVG ids.");
const seenPsgc = new Map();
for (const p of provinces) {
  if (!/^\d{10}$/.test(p.psgc)) err(`${p.id}: psgc "${p.psgc}" is not 10 digits.`);
  for (const m of p.psgcMembers ?? []) if (!/^\d{10}$/.test(m)) err(`${p.id}: member code "${m}" is not 10 digits.`);
  for (const c of p.psgcMembers ?? [p.psgc]) {
    if (seenPsgc.has(c)) err(`PSGC ${c} used by both ${seenPsgc.get(c)} and ${p.id}.`);
    seenPsgc.set(c, p.id);
  }
  const { x, y, width, height } = p.bbox;
  if (x < 0 || y < 0 || x + width > 702.39 + 0.01 || y + height > 1209.44 + 0.01) err(`${p.id}: bbox outside viewBox.`);
  if (!(p.area > 0)) err(`${p.id}: area must be positive.`);
}

// --- labels.json
const labels = JSON.parse(read("src/data/labels.json"));
if (labels.length !== 81) err(`labels.json has ${labels.length} entries.`);
if (!sameSet(labels.map((l) => l.id), ids)) err("labels.json ids differ from SVG ids.");
let flagged = 0;
for (const l of labels) {
  if (l.needsReview) flagged++;
  const rings = geom.get(l.id);
  if (!rings) continue;
  if (!pointInRings(l.x, l.y, rings)) {
    const msg = `${l.id}: label anchor (${l.x}, ${l.y}) is outside its province.`;
    (l.needsReview ? warnings : errors).push(msg);
  }
}

// --- report
console.log(`SVG paths: ${rawCount}   provinces.json: ${provinces.length}   labels.json: ${labels.length} (${flagged} flagged for review)`);
console.log(`PSGC codes tracked: ${seenPsgc.size} (incl. merged members)`);
for (const w of warnings) console.log(`⚠ ${w}`);
if (errors.length) {
  for (const e of errors) console.error(`✖ ${e}`);
  console.error(`\n${errors.length} error(s).`);
  process.exit(1);
}
console.log("✔ Phase 0 outputs are consistent.");
