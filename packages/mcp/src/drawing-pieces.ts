import { materialOf, armsOf, assertNever, hasOption, inEveryLayout, OBJECT_OPTIONS, roofWindowView, orderedStates, configsOf, heightsOf, OPENING_KINDS, SIDE_IDS, footprints, freeFloor, furnishedRooms, quadCentre, sortedIds, zoneBlocks, zoneExtent, type Blocker, type Document, type ZoneRef } from "@fm/domain";
import { swatchName } from "@fm/editor";
import { stairLine } from "./stair-lines";
import type { Blocked, ObjectSummary, PlacementSummary, Region, StateSummary } from "./drawing-types";
import { area, round, touches, xy } from "./drawing-parts";

// The listing's pieces: each object's sizes and places, free floor, and the blocked clearances (warnings).

/** Each object with its sizes and its place per state; with a region, only objects with a footprint touching it. */
export function objectsOf(doc: Document, states: StateSummary[], region: Region | undefined): ObjectSummary[] {
  const quads = footprints(doc);
  const places = new Map<string, Map<string, PlacementSummary>>(); // object → state → place
  const listed = new Set<string>();
  for (const id of sortedIds(doc.placements)) {
    const p = doc.placements[id];
    const quad = quads.get(id);
    const centre = quad ? quadCentre(quad) : null;
    if (!p || !quad || !centre) continue; // a valid document has none
    if (!region || touches(quad, region)) listed.add(p.object);
    const byState = places.get(p.object) ?? new Map<string, PlacementSummary>();
    const sides = SIDE_IDS.filter((side) => p.sides[side]);
    const zoneList: PlacementSummary["zones"] = {};
    for (const side of sides) {
      const e = zoneExtent(doc, p, side);
      zoneList[side] = e && { depth: round(e.depth, 3), start: round(e.start, 3), end: round(e.end, 3) };
    }
    byState.set(p.state, { centre: xy(centre), rotation: p.rotation, config: p.config, on: p.deck ?? "floor", sides, zones: zoneList });
    places.set(p.object, byState);
  }
  return sortedIds(doc.objects).flatMap((id) => {
    const o = doc.objects[id];
    if (!o || !listed.has(id)) return [];
    const sizes: ObjectSummary["sizes"] = {};
    for (const c of configsOf(o)) {
      const w = o.w[c.id];
      const d = o.d[c.id];
      const hz = heightsOf(o, c.id);
      if (w !== undefined && d !== undefined && hz) {
        sizes[c.id] = { width: round(w, 3), depth: round(d, 3), height: round(hz.h, 3), elevation: hz.z === "ceiling" ? hz.z : round(hz.z, 3) };
      }
    }
    const placements: Record<string, PlacementSummary | null> = {};
    for (const s of states) placements[s.id] = places.get(id)?.get(s.id) ?? null;
    const placed = Object.values(placements);
    const first = placed[0];
    // The same place in every layout lists once (mcp.12): a linked piece mostly, whose configuration and zones may still differ.
    const once = first !== null && first !== undefined && placed.every((p) => JSON.stringify(p) === JSON.stringify(first));
    const stair = stairLine(doc, id);
    const options = OBJECT_OPTIONS.filter((x) => hasOption(o, x));
    const arms = armsOf(o);
    const material = materialOf(o.kind);
    const swatch = o.colour === undefined || material === null ? null : swatchName(material, o.colour);
    return [{
      id, kind: o.kind, name: o.name, sizes, ...(once ? { placement: first } : { placements }), ...(stair === null ? {} : { stair }), ...(o.colour === undefined ? {} : { colour: o.colour }), ...(swatch === null ? {} : { swatch }), ...(options.length === 0 ? {} : { options }),
      ...(arms === null ? {} : { arms: { back: round(arms.back, 3), left: round(arms.left, 3) } }),
      ...(o.belowGuard === undefined ? {} : { guard: { kind: o.belowGuard.kind, height: round(Object.values(o.h)[0] ?? 0, 3) }, sides: { left: o.belowGuard.left, right: o.belowGuard.right, end: o.belowGuard.end } }),
      ...(states.length > 1 && o.linked !== true && !inEveryLayout(o.kind) ? { linked: false as const } : {}),
    }];
  });
}

/** Free floor per state for each room furnished in some state (as the web's room tags, spec: layouts), keyed by room. */
export function freeFloorByRoom(doc: Document, states: StateSummary[]): Map<string, Record<string, number | null>> {
  const out = new Map<string, Record<string, number | null>>();
  const furnished = furnishedRooms(doc);
  if (furnished.size === 0) return out;
  for (const s of states) {
    for (const [room, free] of freeFloor(doc, s.id)) {
      if (!furnished.has(room)) continue;
      const perState = out.get(room) ?? {};
      perState[s.id] = free === null ? null : area(free);
      out.set(room, perState);
    }
  }
  return out;
}

/** Every layout's blocked clearances, as get_drawing lists them under each layout, with the layout's id: an edit's warnings. */
export function warningsOf(doc: Document): ({ layout: string } & Blocked)[] {
  return orderedStates(doc).flatMap((s) => blockedIn(doc, s.id, () => true).map((b) => ({ layout: s.id, ...b })));
}

/**
 * A state's blocked use zones and door swings, in zoneBlocks' order, read with names and ids; a zone over two walls
 * reads "wall" once. Only zones `listed` keeps: with a region, those of listed pieces and walls.
 */
export function blockedIn(doc: Document, stateId: string, listed: (ref: ZoneRef) => boolean): Blocked[] {
  return zoneBlocks(doc, stateId).flatMap(({ zone, blockers }) => {
    const name = listed(zone) ? zoneName(doc, zone) : null;
    return name === null ? [] : blockers.map((b) => ({ zone: name, by: blockerName(b) }));
  });
}

function zoneName(doc: Document, ref: ZoneRef): string | null {
  switch (ref.table) {
    case "placements": {
      const o = doc.objects[doc.placements[ref.id]?.object ?? ""];
      return o ? `${o.name} (${o.id}) ${ref.side === "sitUp" ? "sit-up room" : `${ref.side} zone`}` : null;
    }
    case "openings": {
      const o = doc.openings[ref.id];
      return o ? `${OPENING_KINDS[o.kind].noun} ${o.id} swing` : null;
    }
    case "roofWindows": return roofWindowView(doc, ref.id) ? `Balcony roof window ${ref.id} zone` : null;
    default: return assertNever(ref);
  }
}

/** What overlaps a zone: a piece, by name and id, a column by id, or a wall. */
function blockerName(b: Blocker): string {
  switch (b.kind) {
    case "piece": return `${b.name} (${b.object})`;
    case "wall": return "wall";
    case "column": return `column ${b.id}`;
    case "roof": return "roof";
    default: return assertNever(b);
  }
}
