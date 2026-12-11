import { OPENING_KINDS, dot, openingGeometry, perpLeft, roundMm, sub, wallOutlines, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { slideOpening } from "../snapping/placement";
import { roundTo } from "../snapping/policies";
import type { DragTarget, DragTry } from "./types";

// Dragging an opening's end grip (opendrag.02, .03): the moving end goes along the wall by the snap step (free with
// Ctrl, to the centimetre), and within the tolerance it lands on the wall's clear end or a neighbouring opening's end
// on the same wall, a catch winning over the step; the width then stops at the kind's range. Positions are metres along
// the wall's centre line from joint a, as an opening's offset is. I12 checks the rest on every try.

/** The step, the catch tolerance in metres, and Ctrl's free drag. */
export type EndOpts = { step: number; tolerance: number; free: boolean };

/** Where the wall's two long sides both run, along its centre line from joint a: its ends at the corner walls' faces. */
function clearEnds(doc: Document, wallId: string, along: Point): number[] {
  const w = doc.walls[wallId];
  const a = w ? doc.joints[w.a] : undefined;
  const ring = wallOutlines(doc).get(wallId);
  if (!a || !ring) return [];
  const left = perpLeft(along);
  const t = (p: Point): number => dot(sub(p, a), along);
  const plus = ring.filter((p) => dot(sub(p, a), left) > 1e-9).map(t);
  const minus = ring.filter((p) => dot(sub(p, a), left) < -1e-9).map(t);
  return plus.length > 0 && minus.length > 0 ? [Math.max(Math.min(...plus), Math.min(...minus)), Math.min(Math.max(...plus), Math.max(...minus))] : [];
}

/** The opening a drag of its `end` grip by `along` metres along the wall leaves: its offset and width; null if gone. */
export function openingEndTry(doc: Document, openingId: string, end: "a" | "b", along: number, opts: EndOpts): DragTry | null {
  const o = Object.hasOwn(doc.openings, openingId) ? doc.openings[openingId] : undefined;
  const g = o ? openingGeometry(doc, openingId) : null;
  if (!o || !g) return null;
  const stays = end === "a" ? o.offset + o.width : o.offset;
  const moving = end === "a" ? o.offset : o.offset + o.width;
  const raw = moving + along;
  const targets = opts.free ? [] : [
    ...clearEnds(doc, o.wall, g.along),
    ...Object.values(doc.openings).filter((q) => q.wall === o.wall && q.id !== o.id).flatMap((q) => [q.offset, q.offset + q.width]),
  ];
  const caught = targets.filter((t) => Math.abs(t - raw) <= opts.tolerance).sort((p, q) => Math.abs(p - raw) - Math.abs(q - raw))[0];
  const stepped = opts.free ? Math.round(raw * 100) / 100 : moving + roundTo(along, opts.step);
  const pos = caught ?? stepped;
  const r = OPENING_KINDS[o.kind].width;
  const width = roundMm(Math.min(r.max, Math.max(r.min, end === "a" ? stays - pos : pos - stays)));
  return { kind: "openingSize", offset: roundMm(end === "a" ? stays - width : o.offset), width };
}

/**
 * An opening's drag by `delta` on the plan, only its part along the wall counting: a slide of the whole opening, its
 * offset to the centimetre, or an end grip's resize; null for a gone opening.
 */
export function openingDrag(doc: Document, target: Extract<DragTarget, { kind: "opening" | "openingEnd" }>, delta: Point, opts: EndOpts): DragTry | null {
  const o = Object.hasOwn(doc.openings, target.openingId) ? doc.openings[target.openingId] : undefined;
  const g = o ? openingGeometry(doc, target.openingId) : null;
  if (!o || !g) return null;
  const along = dot(delta, g.along);
  return target.kind === "opening" ? { kind: "slide", offset: slideOpening(o.offset, along, opts.step, opts.free) } : openingEndTry(doc, target.openingId, target.end, along, opts);
}
