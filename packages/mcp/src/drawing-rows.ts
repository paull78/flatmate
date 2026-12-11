import { areaM2, areaRoom, sidesOf, orderedStates, dimensionLength, dimensionPoints, OPENING_KINDS, PROJECT_FIELDS, SET_FIELDS, sortedIds, UNDERLAY_ID, underlayRect, type Document, type Wall, openingOutline, outlineTops } from "@fm/domain";
import type { Point } from "@fm/protocol";
import type { AreaSummary, DimensionSummary, DrawingOverview, OpeningSummary, Region, SidesSummary, StateSummary, UnderlaySummary } from "./drawing-types";
import { area, round, touches, xy } from "./drawing-parts";

// The listing's simpler rows: walls' sides and openings, named areas, dimensions, fields, the underlay and bounds.

/** A wall's custom sides as Claude reads them, left out with none (surfaces step 14, inherit.01). */
export function sidesSummary(w: Wall): { sides?: SidesSummary } {
  const s = sidesOf(w);
  if (!s) return {};
  return { sides: { ...(s.left ? { left: s.left } : {}), ...(s.right ? { right: s.right } : {}) } };
}

/** Every named area in ID order, keyed by the face of its room, or null for one outside every room. */
export function areasByRoom(doc: Document): Map<string | null, AreaSummary[]> {
  const out = new Map<string | null, AreaSummary[]>();
  for (const id of sortedIds(doc.areas)) {
    const a = doc.areas[id];
    if (!a) continue;
    const m2 = areaM2(doc, id);
    const roomKey = areaRoom(doc, id)?.face.key ?? null;
    out.set(roomKey, [...(out.get(roomKey) ?? []), { id, name: a.name, centre: xy(a.at), width: a.w, depth: a.d, area: m2 === null ? null : area(m2) }]);
  }
  return out;
}

export function boundsOf(doc: Document): DrawingOverview["bounds"] {
  let box: { min: Point; max: Point } | null = null;
  for (const j of Object.values(doc.joints)) {
    box = box
      ? { min: { x: Math.min(box.min.x, j.x), y: Math.min(box.min.y, j.y) }, max: { x: Math.max(box.max.x, j.x), y: Math.max(box.max.y, j.y) } }
      : { min: j, max: j };
  }
  return box && { min: xy(box.min), max: xy(box.max) };
}

export function statesOf(doc: Document): StateSummary[] {
  return orderedStates(doc).map((s) => ({ id: s.id, name: s.name }));
}

/** A To ceiling window's top, lowest and highest, over its wall's bottom as its sill is (gablewin.16). */
function topOf(doc: Document, openingId: string): { lowest: number; highest: number } {
  const { lowest, highest } = outlineTops(openingOutline(doc, openingId) ?? []);
  return { lowest: round(lowest, 3), highest: round(highest, 3) };
}

/** The openings per wall, each wall's in offset order. */
export function openingsByWall(doc: Document): Map<string, OpeningSummary[]> {
  const out = new Map<string, OpeningSummary[]>();
  const byOffset = Object.values(doc.openings).sort((p, q) => p.offset - q.offset || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  for (const o of byOffset) {
    const offset = round(o.offset, 3);
    const width = round(o.width, 3);
    const row = OPENING_KINDS[o.kind];
    const line: OpeningSummary = {
      id: o.id, kind: o.kind, name: row.label, offset, width,
      ...(row.sideLabel === null ? {} : { side: o.side }),
      ...(row.hingeLabel === null ? {} : { hinge: o.hinge }),
      ...(row.glass === "glazed" ? { glazed: o.glazed } : {}),
      ...(row.fromFloor ? {} : { sill: round(o.sill, 3) }),
      ...(o.head === "ceiling" ? { height: "ceiling" as const, top: topOf(doc, o.id) } : { height: round(o.head - o.sill, 3) }),
      ...(o.sheer === undefined ? {} : { sheer: o.sheer }), // a window's dressing, only when set (hangings.04)
      ...(o.shutterBox === undefined ? {} : { shutterBox: o.shutterBox }),
    };
    out.set(o.wall, [...(out.get(o.wall) ?? []), line]);
  }
  return out;
}

/** The underlay's place and scale; reads two scalars of the row and never its data. */
export function underlayOf(doc: Document): UnderlaySummary | null {
  const row = Object.hasOwn(doc.underlays, UNDERLAY_ID) ? doc.underlays[UNDERLAY_ID] : undefined;
  const rect = underlayRect(doc);
  if (!row || !rect) return null;
  return { bounds: { min: xy({ x: rect.minX, y: rect.minY }), max: xy({ x: rect.maxX, y: rect.maxY }) }, metresPerPixel: row.metresPerPixel, scaled: row.scaled };
}

/** Each dimension with its ends where the walls put them now; with a region, only those touching it. */
export function dimensionsOf(doc: Document, region: Region | undefined): DimensionSummary[] {
  return sortedIds(doc.dimensions).flatMap((id) => {
    const d = doc.dimensions[id];
    const ends = d ? dimensionPoints(doc, d) : null;
    const length = d ? dimensionLength(doc, d) : null;
    if (!d || !ends || length === null) return []; // a valid document has none
    if (region && !touches([ends.a, ends.b], region)) return [];
    return [{ id, from: xy(ends.a), to: xy(ends.b), offset: round(d.offset, 3), length: round(length, 3) }];
  });
}

/** The set project fields and the set's settings by key, in the domain's order (sheet.06). */
export function fieldsOf(doc: Document): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of [...PROJECT_FIELDS, ...SET_FIELDS]) {
    const value = doc.projectFields[f.key]?.value;
    if (value !== undefined) out[f.key] = value;
  }
  return out;
}
