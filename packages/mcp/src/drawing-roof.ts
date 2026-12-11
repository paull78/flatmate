import { assertNever, ridgeEnds, roofWindowType, roofWindowViews, dormerViews, highSide, roofOf, roofCovering, roofStructure, columnOf, deckRefs, wallBodies, wallRange, deckViews, slabArea, sideAt, sideField, type Deck, type Roof, type GuardValue, type PlanSide, type Document } from "@fm/domain";
import type { ColumnSummary, DeckSummary, DormerSummary, EndsWord, Region, RoofSummary, RoofWindowSummary } from "./drawing-types";
import { round, touches, xy } from "./drawing-parts";

// The listing's roof, decks and columns.

export const WORD_OF_FALLS = { "-y": "lower", "+y": "upper", "-x": "left", "+x": "right" } as const;

/** A gable's ends as Claude names them (attic.24, .32): none, both, or the hipped end's side in the words of `falls`. */
function endsWord(r: Roof): EndsWord {
  const [start, end] = ridgeEnds(r.falls);
  switch (r.ends) {
    case "gables": return "none";
    case "hips": return "both";
    case "hipStart": return WORD_OF_FALLS[start];
    case "hipEnd": return WORD_OF_FALLS[end];
    default: return assertNever(r.ends);
  }
}

/** The roof as Claude reads it, or null for a flat ceiling. */
export function roofSummary(doc: Document): RoofSummary | null {
  const r = roofOf(doc);
  if (r.shape === "flat") return null;
  const covering = roofCovering(doc); // the roof's covering, when it has one (surfaces step 14)
  const structure = roofStructure(doc); // the roof's structure, only when on (rafters.06)
  // Its roof windows, each with the slope it lies in, named as `falls` is (roofwin.10); left out with none.
  const windows = roofWindowViews(doc).map((v): RoofWindowSummary => ({ id: v.id, centre: xy(v.at), width: round(v.w, 3), length: round(v.l, 3), slope: WORD_OF_FALLS[v.slope], ...(roofWindowType(v) === "balcony" ? { type: "balcony" } : {}) }));
  // Its dormers, each with its slope and its front along that eave (dormers.13); left out with none.
  const dormers = dormerViews(doc).map((v): DormerSummary => ({ id: v.id, slope: WORD_OF_FALLS[v.falls], from: round(v.at - v.w / 2, 3), to: round(v.at + v.w / 2, 3), height: round(v.height, 3), pitch: round(v.pitch, 1), depth: round(v.depth, 3) }));
  return { shape: r.shape, falls: WORD_OF_FALLS[r.falls], ...(r.shape === "gable" ? { ends: endsWord(r) } : {}), lowSide: round(r.height, 3), pitch: round(r.pitch, 1), highSide: round(highSide(doc), 3), overhang: round(r.overhang, 3), ...(covering ? { covering } : {}), ...(structure ? { structure } : {}), ...(windows.length > 0 ? { windows } : {}), ...(dormers.length > 0 ? { dormers } : {}) };
}

/** The guard of the side that faces `name` on the plan now. */
function sideGuard(deck: Deck, name: PlanSide): GuardValue {
  const g = deck[sideField(sideAt(deck, name))];
  return { kind: g.kind, height: round(g.height, 3) };
}

/** Each deck, by ID; with a region, only those touching it. */
export function decksOf(doc: Document, region: Region | undefined): DeckSummary[] {
  return deckViews(doc).flatMap((v) => {
    if (region && !touches(v.ring, region)) return [];
    return [{
      id: v.id, name: v.name, centre: xy(v.at), width: round(v.w, 3), depth: round(v.d, 3), rotation: v.rotation, corners: v.ring.map(xy),
      top: round(v.top, 3), solid: v.solid, range: { bottom: round(v.range.bottom, 3), top: round(v.range.top, 3) },
      holes: v.holes.map((h) => ({ id: h.id, centre: xy(h.at), width: round(h.w, 3), depth: round(h.d, 3), corners: h.ring.map(xy), guard: { kind: h.guard.kind, height: round(h.guard.height, 3) } })),
      slabArea: round(slabArea(v), 3),
      finish: v.finish, // as a room label lists its own (deck-floors.03)
      guards: { upper: sideGuard(v, "upper"), right: sideGuard(v, "right"), lower: sideGuard(v, "lower"), left: sideGuard(v, "left") }, // by plan name (edges.05)
    }];
  });
}

/** Each column among `ids`, as columnOf sees it; with a region, only those whose body touches it. */
export function columnsOf(doc: Document, ids: readonly string[], region: Region | undefined): ColumnSummary[] {
  const bodies = wallBodies(doc); // every row, a column on a deck included: a region test, not a floor room's (pillars.53)
  return ids.flatMap((id) => {
    const c = columnOf(doc, id);
    const range = wallRange(doc, id);
    const row = doc.walls[id];
    if (!c || !range || !row) return []; // a valid document has none
    if (region && !touches(bodies.get(id) ?? [c.centre], region)) return [];
    const refs = deckRefs(row);
    return [{
      id, centre: xy(c.centre), width: round(c.width, 3), depth: round(c.depth, 3), rotation: round(c.rotation, 3) % 360,
      range: { bottom: round(range.bottom, 3), top: round(range.top, 3) }, inLineOf: c.line && [...c.line],
      ...(refs.base === null ? {} : { on: refs.base }),
      ...(refs.top === null ? {} : { top: refs.top }),
    }];
  });
}
