// The field-of-view round (camera3d.07, .26): the 28 ft two lofts whole and its living room at the closest zoom, at
// fields of view of 30°, 35° and 45°, each at its lowest tilt and at 35°, drawn as look draws them, into PNGs and one
// page side by side for the user to pick from at the first milestone's gate. The house alone, without surroundings.
//   pnpm --filter @fm/server exec tsx scripts/run-seed-samples.ts   (DATA_DIR=<dir>)
//   pnpm --filter @fm/mcp fov-round <data-dir> <out-dir>
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fromStored, upgradeStored, type Document } from "@fm/domain";
import { camera3d, hiddenWalls, lowestTilt, maxZoom, sceneFaces, shellBounds, STYLE_3D, view3dItems, type Camera3dView } from "@fm/editor";
import { isRecord, parseProjectMeta, parseStoredDocument, unwrap } from "@fm/protocol";
import { view3dUniform } from "@fm/render";
import { rasterFaces } from "../src/look3d-png";
import { encodePng } from "../src/png";

const SAMPLE = "28 ft two lofts";
const ROOM = "Living room";
const FOVS = [30, 35, 45];

function sample(dataDir: string): Document {
  for (const f of readdirSync(dataDir).filter((n) => n.endsWith(".json"))) {
    const json: unknown = JSON.parse(readFileSync(join(dataDir, f), "utf8"));
    if (!isRecord(json) || parseProjectMeta(json.meta)?.name !== SAMPLE) continue;
    const doc = parseStoredDocument(json.doc, "empty");
    if (doc) return unwrap(fromStored(upgradeStored(doc)));
  }
  throw new Error(`no "${SAMPLE}" project in ${dataDir}: seed it first with pnpm --filter @fm/server exec tsx scripts/run-seed-samples.ts`);
}

const [dataDir, outDir] = process.argv.slice(2);
if (!dataDir || !outDir) throw new Error("usage: fov-round <data-dir> <out-dir>");
mkdirSync(outDir, { recursive: true });
const doc = sample(dataDir);
const bounds = shellBounds(doc);
if (!bounds) throw new Error("no walls");
const state = Object.values(doc.states).sort((a, b) => a.order - b.order)[0]?.id ?? "";
const room = Object.values(doc.zoneLabels).find((z) => z.name === ROOM);
if (!room) throw new Error(`no "${ROOM}" in ${SAMPLE}`);
const items = view3dItems(doc, state, null, new Set(), true);
const rows: string[] = [];
for (const fov of FOVS) {
  const cells: string[] = [];
  for (const [what, pivot] of [["whole", null], ["room", room.at]] as const) {
    for (const tilt of [lowestTilt("perspective", fov), 35]) {
      const view: Camera3dView = { yaw: 225, tilt, pivot, zoom: pivot === null ? 1 : maxZoom(bounds, pivot, fov), projection: "perspective" };
      const faces = sceneFaces({ items, hidden: hiddenWalls(doc, camera3d(bounds, view, fov)) }, STYLE_3D);
      const { width, height, pixels } = rasterFaces(faces, view3dUniform(bounds, view, fov), STYLE_3D);
      const file = `fov-${fov}-${what}-${tilt}.png`;
      writeFileSync(join(outDir, file), encodePng(width, height, pixels));
      cells.push(`<figure><img src="${file}" width="360"><figcaption>${fov}° · ${what === "whole" ? "the house" : `${ROOM}, closest`} · tilt ${tilt}°</figcaption></figure>`);
    }
  }
  rows.push(`<section><h2>${fov}°</h2><div>${cells.join("")}</div></section>`);
}
writeFileSync(join(outDir, "index.html"), `<!doctype html><meta charset="utf-8"><title>Field of view round</title><style>body{font:14px system-ui;margin:16px}div{display:flex;gap:8px;flex-wrap:wrap}figure{margin:0}</style><h1>${SAMPLE}: field of view</h1>${rows.join("")}`);
console.log(`wrote ${FOVS.length * 4} pictures and index.html to ${outDir}`);
