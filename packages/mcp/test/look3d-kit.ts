import { execute, SURROUNDINGS_VALUES, unwrap, type Document, type Surroundings } from "@fm/domain";
import { lookScene3d, type Angles3d, type LookScene3d } from "@fm/editor";
import { SHADOW } from "@fm/render";
import { drawing, index } from "./fixture-pictures";

// The studio under each surroundings, and pixel helpers, for the look-in-3D tests split across look3d-*.test.ts so they
// run in parallel (surroundings.03, .13, .14).

export const LOOK_PNG_BUDGET_BYTES = 999_285; // look.test.ts: the worst case that showed inline in Claude Code
export const TOLERANCE = 8; // per colour channel

export const studio = drawing("studio");
export const studioState = index.pictures.find((p) => p.drawing === "studio")?.state ?? "";
export const surrounded = (value: Surroundings) => (doc: Document): Document => unwrap(execute(doc, { type: "setProjectField", key: "surroundings", value })).doc;
export const DRAWN = SURROUNDINGS_VALUES.map((s) => s.value); // every surroundings, each with its row
/** Each plate's least share of look's pixels in its exact colour at tilts 10 to 90 (at 10, Outside 1.9 %, Interior 1.0 %, Grid 1.8 %, On wheels 5.5 %). */
export const PLATE_SHARE: Record<Surroundings, number> = { outside: 0.01, interior: 0.005, grid: 0.01, wheels: 0.02 };
export const scene3d = (doc: Document, angles: Angles3d, projection: "perspective" | "orthographic" = "perspective"): LookScene3d => {
  const scene = lookScene3d(doc, studioState, angles, undefined, false, projection);
  if ("refused" in scene) throw new Error(scene.refused);
  return scene;
};
/** A pixel's colour as 0xrrggbb, and back as "#rrggbb" for messages. */
export const rgbAt = (px: Uint8Array, i: number): number => ((px[i] ?? 0) << 16) | ((px[i + 1] ?? 0) << 8) | (px[i + 2] ?? 0);
export const hexOf = (c: number): string => `#${c.toString(16).padStart(6, "0")}`;
/** Pixels of `px` in one of `floors` whose neighbours `r` out are that colour too, so no outline or joint is near. */
export const cleanFloorPixels = (px: Uint8Array, n: number, floors: ReadonlySet<number>, r: number): { x: number; y: number; colour: number }[] => {
  const found: { x: number; y: number; colour: number }[] = [];
  for (let y = r; y < n - r; y++) {
    for (let x = r; x < n - r; x++) {
      const colour = rgbAt(px, 4 * (y * n + x));
      if (!floors.has(colour)) continue;
      let clean = true;
      for (let dy = -r; dy <= r && clean; dy++) for (let dx = -r; dx <= r && clean; dx++) clean = rgbAt(px, 4 * ((y + dy) * n + x + dx)) === colour;
      if (clean) found.push({ x, y, colour });
    }
  }
  return found;
};
/** A colour as 0xrrggbb and as it draws in the sun's shadow (shadows.03): a probe for a face takes either. */
export const lightAndShade = (hex: string): number[] => {
  const c = parseInt(hex.slice(1), 16);
  const shade = [16, 8, 0].reduce((n, s) => n | (Math.round(((c >> s) & 0xff) * SHADOW) << s), 0);
  return [c, shade];
};
export const floorColours = (scene: LookScene3d): Set<number> => new Set(scene.faces.filter((f) => f.owner.startsWith("floor/")).flatMap((f) => lightAndShade(f.color)));
export const YAWS = Array.from({ length: 24 }, (_, i) => 15 * i);
export const TILTS = Array.from({ length: 17 }, (_, i) => 10 + 5 * i);
