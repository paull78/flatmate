import type { EntityKey, Point } from "@fm/protocol";
import { MESSAGES, type Violation } from "./errors";
import { boxOf, inConvex, segmentIntersection, type Box } from "./geometry";
import { EPS, isFloorWall, type Document } from "./model";
import { dormerViews, type DormerView } from "./queries/dormers";
import { wallOutlines } from "./queries/outlines";
import { roofWindowViews } from "./queries/roof-windows";
import { heightOnPlane } from "./planes";
import { OPENING_KINDS } from "./kinds";
import { wallFrame } from "./graph";
import { roofBox, roofOf } from "./roof";

// I29, where a dormer may be (dormers.07): the ceiling is a shed or a gable; it is at least 0.60 m wide; its front is at
// least 0.30 m above the eaves; its roof is flatter than its slope by a degree; full floor walls stand under its whole
// front; it lies within the part whose slope it keeps, back included; it overlaps no other dormer and no roof window.
// One line per clause whatever edit broke it, the clauses in that order, none naming a dormer. With no rows it checks
// nothing, so a drawing without dormers costs what it did.

export const DORMER_MIN_WIDTH = 0.6;
export const DORMER_MIN_RISE = 0.3;
/** Degrees: a dormer's roof is at least this much flatter than its slope, so its back meets the slope. */
export const DORMER_PITCH_MARGIN = 1;

const dormerKey = (id: string): EntityKey => ({ table: "dormers", id });
const CEILING = { table: "ceilings", id: "ceiling" } as const satisfies EntityKey;
/** A side within 1 mm of an edge, a ridge, a hip or another dormer's side is on it (as roof windows, I28). */
const TOUCH = EPS - 1e-9;
/** Metres: a wall's face this near the front's line lies on it (outlines and the box are whole millimetres). */
const ON_LINE = 1e-6;

/** The front's two ends as positions along its edge, lower first, and the edge's fixed coordinate. */
function frontSpan(v: DormerView): { along: "x" | "y"; at: number; from: number; to: number } {
  const [a, b] = v.front;
  const along = Math.abs(a.y - b.y) < ON_LINE ? "x" : "y";
  return along === "x" ? { along, at: a.y, from: Math.min(a.x, b.x), to: Math.max(a.x, b.x) } : { along, at: a.x, from: Math.min(a.y, b.y), to: Math.max(a.y, b.y) };
}

/** The full floor walls whose outline has a side on a dormer's front line, with the stretch of it they cover. */
export function frontWalls(doc: Document, v: DormerView): { id: string; from: number; to: number }[] {
  const span = frontSpan(v);
  const out: { id: string; from: number; to: number }[] = [];
  for (const [id, ring] of wallOutlines(doc)) {
    const w = doc.walls[id];
    if (!w || !isFloorWall(w) || w.top !== "ceiling") continue;
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      if (!q) return;
      const off = (r: Point): number => (span.along === "x" ? r.y : r.x) - span.at;
      if (Math.abs(off(p)) > ON_LINE || Math.abs(off(q)) > ON_LINE) return;
      const [s, t] = span.along === "x" ? [p.x, q.x] : [p.y, q.y];
      const [from, to] = [Math.max(Math.min(s, t), span.from), Math.min(Math.max(s, t), span.to)];
      if (to > from) out.push({ id, from, to });
    });
  }
  return out;
}

/**
 * How far along a wall an opening's offset runs per metre the dormer moves along its eave: +1 or −1 for a wall under
 * its front, by the wall's direction from joint a.
 */
export function offsetPerMetre(doc: Document, v: DormerView, wallId: string): number | null {
  const f = wallFrame(doc, wallId);
  if (!f) return null;
  const d = frontSpan(v).along === "x" ? f.dir.x : f.dir.y;
  return Math.abs(Math.abs(d) - 1) < ON_LINE ? Math.sign(d) : null;
}

/**
 * A dormer's openings (dormers.17): those on a full wall under its front whose span along the eave lies wholly within
 * its width, whatever their height; sorted IDs.
 */
export function dormerOpenings(doc: Document, id: string): string[] {
  const v = dormerViews(doc).find((d) => d.id === id);
  if (!v) return [];
  const span = frontSpan(v);
  const walls = new Set(frontWalls(doc, v).map((w) => w.id));
  const out: string[] = [];
  for (const o of Object.values(doc.openings)) {
    const f = walls.has(o.wall) ? wallFrame(doc, o.wall) : null;
    if (!f) continue;
    const along = (t: number): number => (span.along === "x" ? f.a.x + f.dir.x * t : f.a.y + f.dir.y * t);
    const [s, e] = [along(o.offset), along(o.offset + o.width)];
    if (Math.min(s, e) >= span.from - TOUCH && Math.max(s, e) <= span.to + TOUCH) out.push(o.id);
  }
  return out.sort();
}

/** Whether full walls cover the whole front, within a millimetre. */
function onWalls(doc: Document, v: DormerView): boolean {
  const span = frontSpan(v);
  let reached = span.from;
  for (const s of frontWalls(doc, v).sort((a, b) => a.from - b.from)) {
    if (s.from > reached + TOUCH) return false;
    reached = Math.max(reached, s.to);
  }
  return reached >= span.to - TOUCH;
}

/** How deep two rectangles overlap (the smaller of the two spans), or 0 when apart or touching. */
const overlapDepth = (a: Box, b: Box): number => Math.max(0, Math.min(Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX), Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY)));

/** I29 for every dormer, clause by clause; each overlapping pair once. */
export function dormerViolations(doc: Document): Violation[] {
  const ids = Object.keys(doc.dormers).sort();
  if (ids.length === 0) return [];
  const all = (message: string): Violation[] => ids.map((id) => ({ invariant: "I29", message, entities: [dormerKey(id), CEILING] }));
  const roof = roofOf(doc);
  if (roof.shape === "flat") return all(MESSAGES.dormerFlat);
  if (!roofBox(doc)) return all(MESSAGES.dormerWalls);
  const views = dormerViews(doc);
  const clauses: Violation[][] = [[], [], [], [], [], [], [], []];
  const one = (clause: number, id: string, message: string): void => void clauses[clause]?.push({ invariant: "I29", message, entities: [dormerKey(id), CEILING] });
  for (const id of ids) if (!views.some((v) => v.id === id)) one(5, id, MESSAGES.dormerSlope); // no slope falls its way
  const windows = roofWindowViews(doc);
  views.forEach((v, i) => {
    if (v.w < DORMER_MIN_WIDTH - TOUCH) return one(1, v.id, MESSAGES.dormerWidth);
    if (v.height - heightOnPlane(v.part.plane, v.front[0]) < DORMER_MIN_RISE - TOUCH) one(2, v.id, MESSAGES.dormerFront);
    if (v.pitch < 0 || v.pitch > roof.pitch - DORMER_PITCH_MARGIN) one(3, v.id, MESSAGES.dormerPitch);
    if (!onWalls(doc, v)) one(4, v.id, MESSAGES.dormerWalls);
    if (!v.rect.every((c) => inConvex(c, v.part.ring, TOUCH))) one(5, v.id, MESSAGES.dormerSlope);
    const rect = boxOf(v.rect);
    for (const other of views.slice(i + 1)) {
      if (overlapDepth(rect, boxOf(other.rect)) > TOUCH) clauses[6]?.push({ invariant: "I29", message: MESSAGES.dormersOverlap, entities: [dormerKey(v.id), dormerKey(other.id)] });
    }
    for (const w of windows) {
      if (overlapDepth(rect, w.rect) > TOUCH) clauses[7]?.push({ invariant: "I29", message: MESSAGES.dormerRoofWindow, entities: [dormerKey(v.id), { table: "roofWindows", id: w.id }] });
    }
  });
  return clauses.flat();
}

/**
 * Whether a stretch of a wall's face crosses a dormer's cheek strictly inside it (dormers.21): where the ceiling steps,
 * so a To ceiling window there would have no convex top.
 */
export function crossesCheek(doc: Document, a: Point, b: Point): boolean {
  return dormerViews(doc).some((v) => {
    const [f0, f1, b1, b0] = v.rect;
    if (!f0 || !f1 || !b1 || !b0) return false;
    return [[f1, b1], [b0, f0]].some(([c, d]) => {
      if (!c || !d) return false;
      const hit = segmentIntersection(a, b, c, d);
      return hit.kind === "point" && hit.t > 1e-6 && hit.t < 1 - 1e-6;
    });
  });
}

/**
 * What a delete of these dormers takes with it, in words (dormers.08): "Deleted the dormer and 1 window", or null when
 * they have no openings. Windows, doors or openings, as the openings are.
 */
export function deletedWithDormers(doc: Document, dormerIds: readonly string[]): string | null {
  const ids = dormerIds.flatMap((id) => dormerOpenings(doc, id));
  if (ids.length === 0) return null;
  const groups = new Set(ids.map((id) => {
    const o = doc.openings[id];
    return o ? OPENING_KINDS[o.kind].group : "doorways";
  }));
  const [only] = groups;
  const noun = groups.size === 1 && only === "windows" ? "window" : groups.size === 1 && only === "doors" ? "door" : "opening";
  const what = dormerIds.length === 1 ? "the dormer" : `${dormerIds.length} dormers`;
  return `Deleted ${what} and ${ids.length} ${noun}${ids.length === 1 ? "" : "s"}`;
}
