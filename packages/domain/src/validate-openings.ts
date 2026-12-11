import type { EntityKey } from "@fm/protocol";
import { MESSAGES, type Violation } from "./errors";
import { crossesCheek } from "./dormers";
import { wallFrame } from "./graph";
import { shown, toMm } from "./format";
import { distance } from "./geometry";
import { OPENING_KINDS, SHUTTER_BOX, TO_CEILING_DRESSING, TO_CEILING_FULL_WALL, dressingRefusal, toCeilingRefusal } from "./kinds";
import { openingLabel, type Document, type Opening } from "./model";
import { openingOutline, outlineTops } from "./queries/opening-outline";
import { wallReach, type Reach } from "./queries/openings";
import { HEAD_CLEAR, MIN_OPENING_HEIGHT, wallRange, wallTopOver } from "./queries/vertical";

/** Openings closer than this to each other's reach, or past the wall's end by less, still count as touching. */
const OPENING_TOLERANCE = 1e-9;

const wallKey = (id: string): EntityKey => ({ table: "walls", id });

/**
 * I12 (spec: openings, openkinds.16, sills.02, .04): every opening is on an existing wall, and its reach (`wallReach`: its
 * span, and a pocket door's pocket) lies within the wall (from 0 to its length); it fits the wall's height (a sill from 0,
 * a door's or doorway's at 0, at least MIN_OPENING_HEIGHT tall, HEAD_CLEAR of wall above its head); and two openings on
 * one wall whose reaches overlap along it keep HEAD_CLEAR of wall between them in height, a pocket filling the wall up
 * to its door's head (touching along the wall is fine). A wall on a deck holds them too, from its deck's top (sills.03,
 * which lifted pillars.08). Messages name the
 * openings, and the pocket when it's the pocket that runs off the wall or meets another opening, with a plain sentence
 * for the toast where the composed one won't do.
 */
export function openingViolations(doc: Document): Violation[] {
  const out: Violation[] = [];
  const v = (message: string, entities: EntityKey[]): void => void out.push({ invariant: "I12", message, entities });
  const key = (id: string): EntityKey => ({ table: "openings", id });
  const byWall = new Map<string, Opening[]>();
  for (const id of Object.keys(doc.openings).sort()) {
    const o = doc.openings[id];
    if (!o) continue;
    const wall = doc.walls[o.wall];
    const a = wall && doc.joints[wall.a];
    const b = wall && doc.joints[wall.b];
    if (!wall) {
      v(`${openingLabel(o.kind)} ${id} is on a missing wall`, [key(id)]);
      continue;
    }
    if (!a || !b) continue; // I1 reports the wall
    const range = wallRange(doc, wall.id);
    const top = wallTopOver(doc, wall.id, o.offset, o.offset + o.width); // under a slope, over its own span (roofs.17)
    const fit = range && top !== null ? fitError(doc, o, top - range.bottom, wall.id) : null;
    if (fit) out.push({ invariant: "I12", ...fit, entities: [key(id), wallKey(wall.id)] });
    else if (o.head === "ceiling" && acrossDormerSide(doc, wall.id, o)) v(MESSAGES.openingDormerSide, [key(id), wallKey(wall.id)]); // dormers.21
    const length = distance(a, b);
    const reach = wallReach(o);
    if (!within({ from: o.offset, to: o.offset + o.width }, length)) {
      v(`${openingLabel(o.kind)} ${id} doesn't fit on wall ${wall.id}`, [key(id), wallKey(wall.id)]);
    } else if (!within(reach, length)) {
      const needs = `needs ${shown(o.width)} m of wall past its end`;
      out.push({ invariant: "I12", message: `${OPENING_KINDS[o.kind].label} ${id} ${needs}`, entities: [key(id), wallKey(wall.id)], plain: `A ${OPENING_KINDS[o.kind].label.toLowerCase()} ${needs}` });
    }
    byWall.set(wall.id, [...(byWall.get(wall.id) ?? []), o]);
  }
  for (const [wallId, list] of [...byWall].sort(([x], [y]) => (x < y ? -1 : 1))) {
    const sorted = [...list].sort((p, q) => wallReach(p).from - wallReach(q).from || (p.id < q.id ? -1 : 1));
    sorted.forEach((p, i) => {
      for (const q of sorted.slice(i + 1)) {
        if (wallReach(p).to <= wallReach(q).from + OPENING_TOLERANCE) break; // sorted by start: no later one reaches back
        const [ph, qh] = [headOf(doc, p), headOf(doc, q)];
        const gap = toMm(Math.max(p.sill, q.sill) - Math.min(ph, qh)); // mm of wall between them, negative when they overlap
        const lower = ph <= qh ? p : q;
        const clear = lower.shutterBox ? SHUTTER_BOX.height : HEAD_CLEAR; // a lower window's shutter box fills its height (hangings.04)
        if (gap < 0) out.push({ invariant: "I12", ...overlapMessage(p, q, wallId), entities: [key(p.id), key(q.id)] });
        else if (gap < toMm(clear)) out.push({ invariant: "I12", ...stackMessage(p, q, wallId, gap, clear), entities: [key(p.id), key(q.id)] });
      }
    });
  }
  return out;
}

/** An opening's head for stacking: a To ceiling window's is its outline's highest point (gablewin.07). */
const headOf = (doc: Document, o: Opening): number => (o.head === "ceiling" ? outlineTops(openingOutline(doc, o.id) ?? []).highest : o.head);

/** "A door's", "A window's", "An opening's": the noun a plain sentence starts with. */
function possessive(o: Opening): string {
  const noun = openingLabel(o.kind).toLowerCase();
  return `${/^[aeiou]/.test(noun) ? "An" : "A"} ${noun}'s`;
}

/** Why `o` doesn't fit a wall `height` tall (sills.02), or null when it does; to the millimetre. */
function fitError(doc: Document, o: Opening, height: number, wallId: string): Pick<Violation, "message" | "plain"> | null {
  const name = `${openingLabel(o.kind)} ${o.id}`;
  if (OPENING_KINDS[o.kind].fromFloor && toMm(o.sill) !== 0) {
    return { message: `${name} has a sill of ${shown(o.sill)} m; a door or doorway starts at its wall's bottom`, plain: "A door or doorway starts at its wall's bottom" };
  }
  if (toMm(o.sill) < 0) return { message: `${name}'s sill is below wall ${wallId}'s bottom`, plain: `${possessive(o)} sill can't be below its wall's bottom` };
  if (o.head === "ceiling") return ceilingFitError(doc, o, wallId);
  if (toMm(o.head) - toMm(o.sill) < toMm(MIN_OPENING_HEIGHT)) {
    return { message: `${name} is ${shown(o.head - o.sill)} m tall; an opening must be at least ${shown(MIN_OPENING_HEIGHT)} m tall`, plain: `An opening must be at least ${shown(MIN_OPENING_HEIGHT)} m tall` };
  }
  if ((o.sheer !== undefined || o.shutterBox !== undefined) && !OPENING_KINDS[o.kind].dressings) {
    return { message: `${name} takes no sheer curtain or shutter box`, plain: dressingRefusal(o.kind) };
  }
  if (o.shutterBox && toMm(o.head) + toMm(SHUTTER_BOX.height) > toMm(height)) {
    return { message: `${name}'s shutter box needs ${shown(SHUTTER_BOX.height)} m of wall above its head, under wall ${wallId}'s top at ${shown(height)} m`, plain: `A shutter box needs ${shown(SHUTTER_BOX.height)} m of wall above the window's head` };
  }
  if (toMm(o.head) > toMm(height) - toMm(HEAD_CLEAR)) {
    return {
      message: `${name}'s head at ${shown(o.head)} m is less than ${shown(HEAD_CLEAR)} m under wall ${wallId}'s top at ${shown(height)} m`,
      plain: `${possessive(o)} head must be at least ${shown(HEAD_CLEAR)} m under its wall's top, at ${shown(height)} m`,
    };
  }
  return null;
}

/**
 * Why a To ceiling window doesn't fit (gablewin.03, .05, .06, .12), or null when it does, to the millimetre: a kind
 * that may, on a full wall, with no dressing, its top at or above its sill at both ends of its span (a side 0 tall is
 * a triangle's corner) and at least MIN_OPENING_HEIGHT over it at its highest.
 */
function ceilingFitError(doc: Document, o: Opening, wallId: string): Pick<Violation, "message" | "plain"> | null {
  const name = `${openingLabel(o.kind)} ${o.id}`;
  if (!OPENING_KINDS[o.kind].toCeiling) return { message: `${name} can't follow the ceiling`, plain: toCeilingRefusal(o.kind) };
  if (doc.walls[wallId]?.top !== "ceiling") return { message: `${name} follows the ceiling on wall ${wallId}, which doesn't reach it`, plain: TO_CEILING_FULL_WALL };
  if (o.sheer !== undefined || o.shutterBox !== undefined) return { message: `${name} follows the ceiling and takes no sheer curtain or shutter box`, plain: TO_CEILING_DRESSING };
  const outline = openingOutline(doc, o.id);
  if (!outline) return null;
  const [start, end, ...top] = outline;
  const ends = [top[0]?.t === end?.t ? top[0]?.h : o.sill, top[top.length - 1]?.t === start?.t ? top[top.length - 1]?.h : o.sill];
  const low = Math.min(...ends.map((h) => h ?? o.sill));
  if (toMm(low) < toMm(o.sill)) {
    return { message: `${name}'s top under the ceiling comes down to ${shown(low)} m at one end, below its sill at ${shown(o.sill)} m`, plain: "The ceiling comes down below the window's sill at one end" };
  }
  const tall = outlineTops(outline).highest;
  if (toMm(tall) - toMm(o.sill) < toMm(MIN_OPENING_HEIGHT)) {
    return { message: `${name} is ${shown(tall - o.sill)} m tall at its highest; an opening must be at least ${shown(MIN_OPENING_HEIGHT)} m tall`, plain: `An opening must be at least ${shown(MIN_OPENING_HEIGHT)} m tall` };
  }
  return null;
}

/** Two openings sharing a stretch of wall with less than HEAD_CLEAR of wall between them in height (sills.04). */
function stackMessage(p: Opening, q: Opening, wallId: string, gapMm: number, clear: number): Pick<Violation, "message" | "plain"> {
  const between = `${shown(gapMm / 1000)} m apart in height`;
  return {
    message: `${openingLabel(q.kind)} ${q.id} and ${openingLabel(p.kind).toLowerCase()} ${p.id} on wall ${wallId} are ${between}; stacked openings keep ${shown(clear)} m of wall between them`,
    plain: `Stacked openings keep ${shown(clear)} m of wall between them`,
  };
}

function within(r: Reach, length: number): boolean {
  return r.from >= -OPENING_TOLERANCE && r.to <= length + OPENING_TOLERANCE;
}

/**
 * Why reaches `p` and `q` (in that order along the wall) overlap: their spans, or a pocket door's pocket, which also
 * gets a plain sentence for people (the editor's toast reads it, as for a wall on a deck).
 */
function overlapMessage(p: Opening, q: Opening, wallId: string): Pick<Violation, "message" | "plain"> {
  const spansMeet = p.offset + p.width > q.offset + OPENING_TOLERANCE && q.offset + q.width > p.offset + OPENING_TOLERANCE;
  if (spansMeet) return { message: `${openingLabel(q.kind)} ${q.id} overlaps ${openingLabel(p.kind).toLowerCase()} ${p.id} on wall ${wallId}` };
  const [pocket, other] = OPENING_KINDS[p.kind].pocket && wallReach(p).to > q.offset + OPENING_TOLERANCE ? [p, q] : [q, p];
  const door = OPENING_KINDS[pocket.kind].label.toLowerCase();
  return {
    message: `${openingLabel(other.kind)} ${other.id} overlaps ${door} ${pocket.id}'s pocket on wall ${wallId}`,
    plain: `A ${door}'s pocket would overlap a ${openingLabel(other.kind).toLowerCase()}`, // reads right from either side
  };
}

/** Whether either face of an opening's span on its wall crosses a dormer's cheek (dormers.21). */
function acrossDormerSide(doc: Document, wallId: string, o: Opening): boolean {
  const f = wallFrame(doc, wallId);
  if (!f) return false;
  const at = (t: number, side: number) => ({ x: f.a.x + f.dir.x * t + f.left.x * f.half * side, y: f.a.y + f.dir.y * t + f.left.y * f.half * side });
  return [-1, 1].some((side) => crossesCheek(doc, at(o.offset, side), at(o.offset + o.width, side)));
}
