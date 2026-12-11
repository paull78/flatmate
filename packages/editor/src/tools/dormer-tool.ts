import { DORMER_PITCH, DORMER_WIDTH, defaultDormerHeight, dormerCandidate, execute, newDormerId, roofBox, roundMm, slopeAt, type Command, type Document, type Dormer } from "@fm/domain";
import { assertNever, type Point } from "@fm/protocol";
import { runCommand } from "../commit";
import { visibleDoc } from "../document/open-document";
import type { PointerInput } from "../ports/events";
import type { Host } from "../ports/host";
import type { EditorState, Step } from "../state";
import { refuse } from "../toast";
import { reasonOf } from "../toast-text";
import { roofEdge } from "../view/roof-layer";
import { PREVIEW_OP, type DormerPreview, type OpeningToolState } from "./types";

/** Whether a point lies within the roof's outline on the plan (the walls' box plus the overhang). */
function overRoof(doc: Document, p: Point): boolean {
  const ring = roofEdge(doc);
  const xs = ring.map((q) => q.x);
  const ys = ring.map((q) => q.y);
  return ring.length > 0 && p.x >= Math.min(...xs) && p.x <= Math.max(...xs) && p.y >= Math.min(...ys) && p.y <= Math.max(...ys);
}

/**
 * The Opening tool with "Dormer" armed (dormers.09, .10): over a slope the default dormer follows the pointer, its front
 * on that slope's eave and centred on the pointer along it (kept on the eave near the box's ends), red where I29 would
 * refuse it; walls are not hovered. A click adds exactly the ghost and selects it; the choice stays armed; a refused
 * click toasts the clause's line.
 */
export function dormerPointer(state: EditorState, tool: OpeningToolState, e: PointerInput, host: Host): Step {
  if (!state.document || !state.pointer) return { state, effects: [] };
  switch (e.type) {
    case "pointerMove":
    case "pointerUp":
      return { state: withDormerGhost(state, tool), effects: [] };
    case "pointerDown": {
      const ghost = ghostAt(visibleDoc(state.document), state.pointer.world);
      if (!ghost) return { state, effects: [] };
      if (!ghost.ok) return refuse(state, dormerReason(state, ghost) ?? "", host);
      const opId = host.newId();
      const out = runCommand(state, addCommand(ghost.view, opId), host);
      const added = out.committed ? [{ table: "dormers" as const, id: newDormerId(opId) }] : state.selection;
      return { state: withDormerGhost({ ...out.state, selection: added }, tool), effects: out.effects };
    }
    default:
      return assertNever(e.type);
  }
}

/** The command a click sends: the ghost's own row, so the ghost is the click. */
function addCommand(row: Dormer, opId: string): Command {
  return { type: "addDormer", opId, falls: row.falls, at: row.at, w: row.w, height: row.height, pitch: row.pitch };
}

/** The default dormer on the slope under the point, centred on it along that eave and kept on it; null off the roof. */
function ghostAt(doc: Document, world: Point): DormerPreview | null {
  const box = roofBox(doc);
  const falls = box && overRoof(doc, world) ? slopeAt(doc, world) : null;
  if (!box || !falls) return null;
  const alongX = falls === "-y" || falls === "+y";
  const [lo, hi] = alongX ? [box.minX, box.maxX] : [box.minY, box.maxY];
  const half = DORMER_WIDTH / 2;
  const at = roundMm(Math.min(Math.max(alongX ? world.x : world.y, lo + half), hi - half));
  const row: Dormer = { id: newDormerId(PREVIEW_OP), falls, at, w: DORMER_WIDTH, height: defaultDormerHeight(doc, falls), pitch: DORMER_PITCH };
  const view = dormerCandidate(doc, row);
  return view ? { view, ok: execute(doc, addCommand(row, PREVIEW_OP)).ok } : null;
}

/** The ghost at the pointer, on the visible document, drawn as an overlay; no wall is hovered or previewed. */
function withDormerGhost(state: EditorState, tool: OpeningToolState): EditorState {
  const doc = state.document ? visibleDoc(state.document) : null;
  const dormer = doc && state.pointer ? ghostAt(doc, state.pointer.world) : null;
  return { ...state, tool: { name: "opening", state: { ...tool, preview: null, roofWindow: null, dormer } }, snap: null, hover: null, hoverHandle: null };
}

/** Why a red ghost is refused, worked out only when asked (clarity.03). */
export function dormerReason(state: EditorState, ghost: DormerPreview): string | null {
  const doc = state.document ? visibleDoc(state.document) : null;
  return doc && reasonOf(doc, addCommand(ghost.view, PREVIEW_OP));
}
