import { outsideDoors, roofOf, trailerOf, type Document } from "@fm/domain";
import type { UiAction } from "./ports/events";
import { DEFAULT_LIGHTING_3D, mergeLighting3d, type Lighting3d } from "./lighting";
import { activeStateId, type EditorState } from "./state";
import { visibleDoc } from "./document/open-document";
import type { Mods } from "./types";
import { idsKey, idsOf, memoLast } from "./view/memo";
import { camera3d, clampTilt, DEFAULT_ANGLES, DEFAULT_VIEW, panBy, shellBounds, zoomAt } from "./view3d/camera3d";
import { aroundShell, onWheels } from "./view3d/ground-faces";
import { hiddenWalls } from "./view3d/hidden";
import { view3dItems } from "./view3d/items";
import { withoutLofts } from "./view3d/lofts";
import { roofFaces } from "./view3d/roof-faces";
import { structureFaces } from "./view3d/structure-faces";
import { roofCasterFaces } from "./view3d/shadow-casters";
import { STYLE_3D } from "./view3d/style";
import { framedBounds, surroundingsRow } from "./view3d/surroundings";
import type { Bounds3, Camera3dView, Face3d, View3d, View3dFrame } from "./view3d/types";

// The 3D view's per-viewer state (heights.18, .19, real3d.03, camera3d.06): open, its size and its camera's view (yaw,
// tilt, pivot, zoom, projection); a preference like the active layout, never synced, saved or undone. Its keys and the panel's buttons change it; the render effect carries the picture's
// input while it is open.

type View3dSize = View3dFrame["size"];
export type View3dState = Camera3dView & { open: boolean; size: View3dSize; roof: boolean; lofts: boolean; lighting: Lighting3d };

export const CLOSED_3D: View3dState = { open: false, size: "corner", ...DEFAULT_VIEW, roof: false, lofts: true, lighting: DEFAULT_LIGHTING_3D };

type View3dUi = Extract<UiAction, { type: "toggle3d" | "set3dLighting" | "set3dSize" | "turn3d" | "orbit3d" | "zoom3d" | "pan3d" | "reset3d" | "toggleRoof3d" | "toggleLofts3d" }>;

/**
 * Degrees a pixel of drag turns the view (real3d.04, .26). Right lowers the yaw: the camera circles clockwise, so the
 * model turns counter-clockwise and its near side moves right with the hand. Down raises the tilt: more from above.
 */
export const ORBIT_DEG_PER_PX = 0.4;

/** An angle in degrees, 0 to under 360, rounded to a nanodegree so drags summing 0.4° steps read back clean. */
export const wrapped = (deg: number): number => Math.round((((deg % 360) + 360) % 360) * 1e9) / 1e9 % 360;
const roofCastersFor = memoLast((doc: Document): Face3d[] => roofCasterFaces(doc, STYLE_3D));
const NO_ROOF_CASTERS: readonly Face3d[] = [];

export function onView3dUi(state: EditorState, action: View3dUi): EditorState {
  const v = state.view3d;
  switch (action.type) {
    case "toggle3d": return { ...state, view3d: { ...v, open: !v.open } };
    case "set3dLighting": return { ...state, view3d: { ...v, lighting: mergeLighting3d(v.lighting, action.lighting) } };
    case "set3dSize": return { ...state, view3d: { ...v, open: true, size: action.size } };
    case "turn3d": return { ...state, view3d: { ...v, yaw: wrapped(v.yaw + 90 * action.by) } }; // a quarter turn from wherever it is
    case "orbit3d": {
      const tilt = clampTilt(v.projection, v.tilt + ORBIT_DEG_PER_PX * action.dy); // the projection's lowest (camera3d.08)
      return { ...state, view3d: { ...v, yaw: wrapped(v.yaw - ORBIT_DEG_PER_PX * action.dx), tilt } };
    }
    case "zoom3d": { // at the cursor, as the plan's wheel: exp(−deltaY × 0.01) (camera3d.03, .15)
      const bounds = state.document ? framed(visibleDoc(state.document), true) : null;
      return bounds === null ? state : { ...state, view3d: { ...v, ...zoomAt(bounds, v, action.at, Math.exp(-action.deltaY * 0.01)) } };
    }
    case "pan3d": { // the pivot over its plane; the stored zoom kept (camera3d.14, .21)
      const bounds = state.document ? framed(visibleDoc(state.document), true) : null;
      return bounds === null ? state : { ...state, view3d: { ...v, pivot: panBy(bounds, v, action.dx, action.dy, action.side) } };
    }
    case "reset3d": return { ...state, view3d: { ...v, ...DEFAULT_ANGLES, pivot: null, zoom: 1 } }; // the whole house (camera3d.06)
    case "toggleRoof3d": return { ...state, view3d: { ...v, roof: !v.roof } }; // the Roof switch (roofs.13)
    case "toggleLofts3d": return { ...state, view3d: { ...v, lofts: !v.lofts } }; // the Lofts switch (camera3d.50)
    default: { const never: never = action; return never; }
  }
}

/**
 * The 3D keys (heights.07, .31): 3 shows or hides the view; ⇧3 (the key 3 with Shift, or # or £ as layouts send it)
 * switches corner and split; [ and ] turn it, with Alt too (Italian Mac layouts type them with Alt). Never with Ctrl or
 * Cmd. Null for any other key. Value fields capture digits before this runs (keys.ts).
 */
export function view3dKey(state: EditorState, key: string, mods: Mods): EditorState | null {
  if (mods.ctrl || mods.meta) return null;
  if ((key === "3" && mods.shift) || key === "#" || key === "£") return onView3dUi(state, { type: "set3dSize", size: state.view3d.size === "corner" ? "split" : "corner" });
  if (key === "3") return onView3dUi(state, { type: "toggle3d" });
  if (key === "]" && state.view3d.open) return onView3dUi(state, { type: "turn3d", by: 1 });
  if (key === "[" && state.view3d.open) return onView3dUi(state, { type: "turn3d", by: -1 });
  return null;
}

/** The 3D panel's input for the render effect, or null when the view is closed or nothing frames it. */
export function view3dFrame(state: EditorState): View3dFrame | null {
  const v = state.view3d;
  const layout = activeStateId(state);
  if (!v.open || !state.document || layout === null) return null;
  const selected = state.selection.flatMap((r) => (r.table === "placements" || r.table === "decks" ? [r.id] : []));
  const f = state.flip;
  const doc = visibleDoc(state.document);
  // On, the house is seen from outside: no wall hidden, and its roof drawn when it has one (Outside under a flat ceiling,
  // inherit step 07).
  const roof = v.roof && roofOf(doc).shape !== "flat";
  const bounds = framed(doc, true);
  if (bounds === null) return null;
  // The walls the eye sees from outside, by the camera the frame draws with (camera3d.10, step 05).
  const hidden = v.roof ? "" : idsKey([...hiddenWalls(doc, camera3d(bounds, v))]);
  const scene = sceneFor(doc, layout, f?.from ?? null, f?.to ?? null, f?.t ?? 0, idsKey(selected), hidden, state.finishesOn, true, roof, v.lofts);
  return scene === null ? null : frameFor(scene, v.yaw, v.tilt, v.pivot?.x ?? null, v.pivot?.y ?? null, v.zoom, v.projection, v.size, v.lighting, v.lighting.roofShadows ? roofCastersFor(doc) : NO_ROOF_CASTERS);
}

/**
 * A project card's 3D frame (cycle cards), or null without walls: finishes on, nothing selected, and no ground or
 * background, whose opaque rings would cover the card's grid (surroundings.07); on wheels its trailer, framed as the
 * panel frames it.
 */
export function cardFrame3d(doc: Document, layout: string, flip: { from: string; to: string; t: number } | null, yaw: number, tilt: number): View3dFrame | null {
  const bounds = framed(doc, false);
  if (bounds === null) return null;
  const hidden = idsKey([...hiddenWalls(doc, camera3d(bounds, { ...DEFAULT_VIEW, yaw, tilt }))]);
  const scene = sceneFor(doc, layout, flip?.from ?? null, flip?.to ?? null, flip?.t ?? 0, "", hidden, true, false, false, true); // a card always shows the lofts
  return scene === null ? null : frameFor(scene, yaw, tilt, null, null, 1, DEFAULT_VIEW.projection, "corner"); // the whole house
}

/**
 * The box the scene frames, before the scene is built (camera3d step 05): the walls' box, or with surroundings its
 * framed box (`aroundShell`'s for the panel; a card's only on wheels, `onWheels`'), so the camera that hides walls is
 * the camera that draws them. Null without walls.
 */
function framed(doc: Document, ground: boolean): Bounds3 | null {
  const shell = shellBounds(doc);
  if (!shell) return null;
  const row = surroundingsRow(doc)?.row;
  return row && (ground || row.below > 0) ? framedBounds(row, shell) : shell;
}

/**
 * The scene by value (graphics step 03, AC-04; real3d.11): the same object while nothing it shows changes, so the 3D
 * renderer builds its triangles once per scene. The flip, the selection and the hidden walls come in as values, being
 * new objects on every event; the hidden walls change only when the eye crosses a wall's outer plane (camera3d.10). The document
 * is the visible one, which a drag's preview leaves alone (the preview lives in the Scene's document). `finishes` is
 * the viewer's Finishes switch (finishes.09). `ground`: whether the document's surroundings draw, with their
 * pulled-back box and background, or only a trailer on wheels, as a card's; an argument, as the panel and a card share
 * this one memo.
 */
const sceneFor = memoLast(
  (doc: Document, layout: string, flipFrom: string | null, flipTo: string | null, flipT: number, selection: string, hidden: string, finishes: boolean, ground: boolean, roof: boolean, lofts: boolean): View3d | null => {
    const shell = shellBounds(doc);
    if (!shell) return null;
    const flip = flipFrom !== null && flipTo !== null ? { from: flipFrom, to: flipTo, t: flipT } : null;
    const items = view3dItems(doc, layout, { flip, selection: idsOf(selection), finishes, roof });
    const scene: View3d = { items: lofts ? items : withoutLofts(doc, items), bounds: shell, hidden: idsOf(hidden), structure: structureFaces(doc, STYLE_3D), ...(roof ? { roof: roofFaces(doc, STYLE_3D, finishes) } : {}) };
    const row = surroundingsRow(doc)?.row; // undefined: None, today's scene
    if (!row) return scene;
    const wheels = { trailer: trailerOf(doc), doors: outsideDoors(doc) };
    return { ...scene, ...(ground ? aroundShell(row, shell, wheels) : onWheels(row, shell, wheels)) };
  },
);

/** The frame by value: the scene, the camera's view and the size, the same object while none changes. */
const frameFor = memoLast(
  (scene: View3d, yaw: number, tilt: number, pivotX: number | null, pivotY: number | null, zoom: number, projection: Camera3dView["projection"], size: View3dSize, lighting?: Lighting3d, roofCasters?: readonly Face3d[]): View3dFrame => ({
    scene, view: { yaw, tilt, pivot: pivotX === null || pivotY === null ? null : { x: pivotX, y: pivotY }, zoom, projection }, size, ...(lighting ? { lighting } : {}), ...(roofCasters ? { roofCasters } : {}),
  }),
);
