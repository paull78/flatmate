import type { Point } from "@fm/protocol";
import { outsideDoors, roofOf, trailerOf, type Document } from "@fm/domain";
import { camera3d, clampPivot, lowestTilt, maxZoom, shellBounds, TILT_MAX } from "./camera3d";
import { aroundShell } from "./ground-faces";
import { hiddenWalls } from "./hidden";
import { view3dItems } from "./items";
import { withoutLofts } from "./lofts";
import { sceneFaces } from "./scene-faces";
import { STYLE_3D, type Style3d } from "./style";
import { surroundingsRow } from "./surroundings";
import type { Angles3d, Bounds3, Camera3dView, Face3d, View3d } from "./types";
import { DEFAULT_LIGHTING_3D, mergeLighting3d, type Lighting3d } from "../lighting";
import { roofCasterFaces, shadowCasterFaces } from "./shadow-casters";
import { roofFaces } from "./roof-faces";
import { structureFaces } from "./structure-faces";

/**
 * What Claude's 3D look draws (real3d.11): the faces, the box the camera frames and its view, the colours; never pixels.
 * With surroundings, the ground's faces come first, the box is pulled back and the background is the surroundings'.
 */
/** `casters`: the faces that cast the sun's shadows: the house without the ground, every wall whatever the cutaway (shadows.02, .20). */
export type LookScene3d = { faces: Face3d[]; casters: Face3d[]; lighting: Lighting3d; bounds: Bounds3; view: Camera3dView; background: string; edge: string; caption: string };

/**
 * What look takes beyond the angles (camera3d.11, .50, .54): `centre`, the pivot's plan point (null: the house's centre);
 * `zoom`, 1 for the whole house and more to come closer; `lofts`, false to hide them as the panel's switch does.
 */
export type LookOptions = { centre?: Point | null; zoom?: number; lofts?: boolean; shadows?: boolean; roofShadows?: boolean; sunDirection?: number; sunHeight?: number };

/**
 * Claude's `look` in 3D (heights.20, .32, real3d.06, camera3d.02): the faces of `state` seen at `angles` (the yaw taken
 * round the circle), in perspective unless `projection` says orthographic (tests and frozen pictures, camera3d.20), for
 * the shell's raster3d to draw as the panel's WebGL does. Refused for a tilt outside the projection's range (the
 * orbit's own), without walls (nothing frames the camera) or for an unknown state.
 */
export function lookScene3d(
  doc: Document,
  state: string,
  angles: Angles3d,
  style: Style3d = STYLE_3D,
  roof = false,
  projection: Camera3dView["projection"] = "perspective",
  { centre: at = null, zoom = 1, lofts = true, shadows, roofShadows, sunDirection, sunHeight }: LookOptions = {},
): LookScene3d | { refused: string } {
  const lowest = lowestTilt(projection);
  if (!(angles.tilt >= lowest && angles.tilt <= TILT_MAX)) return { refused: `The tilt is ${lowest} to ${TILT_MAX} degrees` };
  const shell = shellBounds(doc);
  if (!shell) return { refused: "Nothing to look at in 3D yet: draw some walls" };
  // The pivot and the zoom as the panel's (camera3d.11, .16): refused, not held, so Claude learns the range.
  if (at !== null && (clampPivot(shell, at).x !== at.x || clampPivot(shell, at).y !== at.y)) return { refused: `The point is outside the house: x ${m(shell.min.x)} to ${m(shell.max.x)}, y ${m(shell.min.y)} to ${m(shell.max.y)}` };
  if (!(zoom >= 1)) return { refused: "The zoom is 1, the whole house, or more" };
  const seen = { yaw: ((angles.yaw % 360) + 360) % 360, tilt: angles.tilt };
  const s = Object.hasOwn(doc.states, state) ? doc.states[state] : undefined;
  if (!s) return { refused: `No layout state has the id ${state}` };
  const surroundings = surroundingsRow(doc); // null: None, today's picture
  const around = surroundings ? aroundShell(surroundings.row, shell, { trailer: trailerOf(doc), doors: outsideDoors(doc) }, style) : null; // as the panel's scene has it
  const all = view3dItems(doc, state, { finishes: true, roof }); // finishes always: look has no switch; smoke ways through the roof with it (chimney.05)
  const items = lofts ? all : withoutLofts(doc, all); // the Lofts switch's picture (camera3d.50)
  const roofed = roof && roofOf(doc).shape !== "flat"; // as the panel's Roof switch: the roof over every wall (roofs.13)
  // Under a flat ceiling `roof` is the Outside switch: every wall, no roof (inherit step 07).
  const bounds = around?.bounds ?? shell;
  const closest = Math.floor(maxZoom(bounds, at) * 10) / 10; // one decimal down, so the zoom it names draws
  if (zoom > maxZoom(bounds, at)) return { refused: `The closest zoom at that point is ${closest.toFixed(1)}` };
  const view: Camera3dView = { ...seen, pivot: at, zoom, projection };
  const turned = at !== null || zoom !== 1 ? `; turning round (${m(at?.x ?? (bounds.min.x + bounds.max.x) / 2)}, ${m(at?.y ?? (bounds.min.y + bounds.max.y) / 2)}), zoom ${zoom.toFixed(1)}` : "";
  const hiddenLofts = lofts ? "" : "; the lofts hidden";
  const house = sceneFaces({ items, hidden: roof ? new Set() : hiddenWalls(doc, camera3d(bounds, view)), structure: structureFaces(doc, style), ...(roofed ? { roof: roofFaces(doc, style, true) } : {}), ...(around?.trailer ? { trailer: around.trailer } : {}) }, style); // its trailer last
  const faces = around ? [...around.ground, ...house] : house; // the ground first, as the panel draws it
  const lighting = mergeLighting3d(DEFAULT_LIGHTING_3D, { shadows, roofShadows, sunDirection, sunHeight });
  const castScene: View3d = { items, bounds, hidden: new Set(), structure: structureFaces(doc, style), ...(around?.trailer ? { trailer: around.trailer } : {}) };
  const castRoof = lighting.roofShadows ? roofCasterFaces(doc, style) : [];
  const casters = lighting.shadows ? shadowCasterFaces(castScene, castRoof, style) : [];
  // Named, so Claude doesn't read the ground as drawing content (surroundings.15).
  const named = surroundings ? `; round it, the ${surroundings.label} surroundings, not part of the drawing` : "";
  return {
    faces, casters, lighting, bounds, view, edge: style.edge,
    background: around?.background ?? style.background, // the surroundings' own, over the palette's
    caption: `3D view of ${s.name}, yaw ${round(seen.yaw)}°, tilt ${round(seen.tilt)}°; ${roofed ? "the roof drawn over every wall" : roof ? "every wall shown from outside, no roof" : "shell walls facing the camera are hidden, the ceiling is not drawn"}${lighting.shadows && (lighting.sunDirection !== DEFAULT_LIGHTING_3D.sunDirection || lighting.sunHeight !== DEFAULT_LIGHTING_3D.sunHeight || lighting.roofShadows) ? `; sun ${round(lighting.sunDirection)}°, height ${round(lighting.sunHeight)}°, roof shadows ${lighting.roofShadows ? "on" : "off"}` : ""}${lighting.shadows ? "" : "; shadows off"}${named}${turned}${hiddenLofts}`,
  };
}

const round = (deg: number): number => Math.round(deg * 10) / 10;

const m = (v: number): string => v.toFixed(2);
