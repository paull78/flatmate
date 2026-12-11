import { DEFAULT_BALCONY_ROOF_WINDOW, DEFAULT_ROOF_WINDOW, execute, newRoofWindowId, roofWindowCandidate, roundMm, type Command, type Document, type RoofWindowType } from "@fm/domain";
import { assertNever, type Point } from "@fm/protocol";
import { runCommand } from "../commit";
import { visibleDoc } from "../document/open-document";
import type { PointerInput } from "../ports/events";
import type { Host } from "../ports/host";
import type { EditorState, Step } from "../state";
import { refuse } from "../toast";
import { reasonOf } from "../toast-text";
import { roofEdge } from "../view/roof-layer";
import { snapRoofWindowAt } from "./roof-window-edit";
import { PREVIEW_OP, type OpeningToolState, type RoofWindowPreview } from "./types";

/**
 * The Opening tool with "Roof window" armed (roofwin.02, .17): over the roof (within its outline: the walls' box plus
 * the overhang, cut where the slope meets the floor along eaves and hipped ends) a Large window follows the pointer, red
 * where I28 would refuse it; walls are not hovered. A click adds it and selects it; the choice stays armed; a refused
 * click toasts why. Every level places it: the rule reads the floor walls' box.
 */
export function roofWindowPointer(state: EditorState, tool: OpeningToolState, e: PointerInput, host: Host, type: RoofWindowType): Step {
  if (!state.document || !state.pointer) return { state, effects: [] };
  switch (e.type) {
    case "pointerMove":
    case "pointerUp":
      return { state: withRoofPreview(state, tool, type), effects: [] };
    case "pointerDown": {
      const preview = previewAt(visibleDoc(state.document), state.pointer.world, toleranceOf(state), type);
      if (!preview) return { state, effects: [] };
      if (!preview.ok) return refuse(state, roofWindowReason(state, preview) ?? "", host);
      const opId = host.newId();
      const out = runCommand(state, addCommand(preview, opId), host);
      const added = out.committed ? [{ table: "roofWindows" as const, id: newRoofWindowId(opId) }] : state.selection;
      return { state: withRoofPreview({ ...out.state, selection: added }, tool, type), effects: out.effects };
    }
    default:
      return assertNever(e.type);
  }
}

/** The command a click sends: the ghost's own rectangle and type, so the ghost is the click. */
function addCommand(preview: RoofWindowPreview, opId: string): Command {
  const { at, w, l, type } = preview.view;
  return { type: "addRoofWindow", opId, at, w, l, ...(type === "balcony" ? { windowType: type } : {}) };
}

const inside = (ring: readonly Point[], p: Point): boolean => {
  const xs = ring.map((q) => q.x);
  const ys = ring.map((q) => q.y);
  return ring.length > 0 && p.x >= Math.min(...xs) && p.x <= Math.max(...xs) && p.y >= Math.min(...ys) && p.y <= Math.max(...ys);
};

/**
 * The type's default window (Large, or the balcony Large) centred at the point, if the point is over the roof, its sides
 * landing on the box's edges and other windows' sides within `tol` as a drag's do (roofwin.09); `tol` 0 with Ctrl.
 */
function previewAt(doc: Document, world: Point, tol: number, type: RoofWindowType): RoofWindowPreview | null {
  if (!inside(roofEdge(doc), world)) return null;
  const size = type === "balcony" ? DEFAULT_BALCONY_ROOF_WINDOW : DEFAULT_ROOF_WINDOW;
  const row = { id: newRoofWindowId(PREVIEW_OP), at: { x: roundMm(world.x), y: roundMm(world.y) }, w: size.w, l: size.l, ...(type === "balcony" ? { type } : {}) };
  const free = roofWindowCandidate(doc, row);
  if (!free) return null;
  const at = snapRoofWindowAt(doc, null, row.at, free, tol);
  const view = roofWindowCandidate(doc, { ...row, at });
  if (!view) return null;
  return { view, ok: execute(doc, addCommand({ view, ok: false }, PREVIEW_OP)).ok };
}

/** The snap tolerance in metres at the pointer: none with Ctrl. */
const toleranceOf = (state: EditorState): number => (state.pointer?.mods.ctrl ? 0 : state.snapSettings.tolerancePx / state.camera.zoom);

/** The preview at the pointer, on the visible document, drawn as an overlay; no wall is hovered or previewed. */
function withRoofPreview(state: EditorState, tool: OpeningToolState, type: RoofWindowType): EditorState {
  const doc = state.document ? visibleDoc(state.document) : null;
  const roofWindow = doc && state.pointer ? previewAt(doc, state.pointer.world, toleranceOf(state), type) : null;
  return { ...state, tool: { name: "opening", state: { ...tool, preview: null, roofWindow, dormer: null } }, snap: null, hover: null, hoverHandle: null };
}

/** Why a red preview is refused, worked out only when asked (clarity.03). */
export function roofWindowReason(state: EditorState, preview: RoofWindowPreview): string | null {
  const doc = state.document ? visibleDoc(state.document) : null;
  return doc && reasonOf(doc, addCommand(preview, PREVIEW_OP));
}
