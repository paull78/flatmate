import { floorRings, roofOf, ceilingHeight, zones, type Document } from "@fm/domain";
import { roofFaces } from "./roof-faces";
import { structureFaces } from "./structure-faces";
import { sceneFaces } from "./scene-faces";
import { STYLE_3D, type Style3d } from "./style";
import type { Face3d, View3d } from "./types";
import { ccw } from "./prism";

/** Roof and framing geometry that casts while the drawn roof is hidden. */
export function roofCasterFaces(doc: Document, style: Style3d = STYLE_3D): Face3d[] {
  if (roofOf(doc).shape !== "flat") return [...structureFaces(doc, style), ...roofFaces(doc, style, false)];
  const z = ceilingHeight(doc);
  return zones(doc).map((zone, i) => {
    const { outer, holes } = floorRings(zone);
    const points = ccw(outer).map((p) => ({ x: p.x, y: p.y, z }));
    const holePoints = holes.map((ring) => ring.map((p) => ({ x: p.x, y: p.y, z })));
    return { points, holes: holePoints, color: style.roof.lit, owner: `roof/ceiling/${i}` };
  });
}

/** Shadow casters ignore camera-hidden walls and ground. Explicit roof geometry replaces scene roof and structure. */
export function shadowCasterFaces(scene: View3d, roofCasters?: readonly Face3d[], style: Style3d = STYLE_3D): Face3d[] {
  const base = { ...scene, hidden: new Set<string>() };
  return sceneFaces(roofCasters === undefined ? base : { ...base, roof: roofCasters, structure: [] }, style);
}
