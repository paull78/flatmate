import { areaAbove, assertNever, ceilingHeight, roofWindowView, outsideOf, roomWallsOf, deckRefs, wallRange, cutHeight, deckViews, levels, DEFAULT_WALL_THICKNESS, halfWallTop, sheetListIsAutomatic, orphanLabelIds, sortedIds, zones, type Document, type ZoneRef, offAxisAngle } from "@fm/domain";
import { sectionLines } from "./section-lines";
import { sheetLines } from "./sheet-lines";
import type { DrawingCounts, DrawingOverview, DrawingSummary, LabelSummary, LayoutSummary, LevelSummary, ProjectSummary, Region, RoomSummary, WallSummary } from "./drawing-types";
import { area, AREA_ABOVE_HEIGHT, inside, MAX_LISTED_WALLS, round, touches, xy } from "./drawing-parts";
import { blockedIn, freeFloorByRoom, objectsOf } from "./drawing-pieces";
import { columnsOf, decksOf, roofSummary } from "./drawing-roof";
import { areasByRoom, boundsOf, dimensionsOf, fieldsOf, openingsByWall, sidesSummary, statesOf, underlayOf } from "./drawing-rows";

// What get_drawing and every successful edit return (spec: mcp): a compact JSON summary in metres (areas in m²),
// listed in full up to MAX_LISTED_WALLS walls, otherwise an overview with counts and bounds. A wall lists its
// thickness only when it is not the default 0.20 m, so a drawing of default walls reads as before.
// Layout states (spec: layouts): the states by ID in order; each object with its sizes and its place in every state
// (the footprint's centre, or null where it is absent); the free floor per state of rooms furnished in some state.
// Openings (spec: openings): under their wall in offset order, only on walls that have some; a window leaves out the
// side, hinge and glazing it ignores. The overview counts them.
// Dimensions (dims): each with its ends worked out from the walls now, left out when there are none; rooms list their
// clear floor outline so Claude can hand a corner back to add_dimension (millimetre rounding stays inside the 1 mm
// anchor tolerance). The overview counts dimensions.
// Holes (holes.08): a room around a closed group of walls lists each hole's outline (centreline ring) and floor (its
// footprint, given when the room's area is available); rooms without holes leave the field out, and areas are net.
// Headroom (attic.12, .25): `areaAbove150`, a room's floor under a ceiling of at least 1.50 m, only for a room with some
// floor under a lower one (0 when none is above) and an available area.
// Clearance (smart.13, .20): each placement lists its use-zone sides and, for each side that is on, its zone's depth and
// insets as zoneExtent resolves them (furnish.20), and each listed state every blocked use zone and door swing with
// what blocks it, ids beside names, as warnings; the overview leaves them out.
// Classes (furnish.19): a legend of each listed object's kind to its semantic class, once per kind in kinds-table
// order, left out when no object is listed and in the overview.
// Decks (decks.08, .16): each deck as deckViews sees it, its centre, size, rotation, corners (its ring), top, solid flag
// and range in height; with a region, those whose corners touch it. Each placement says what it stands on (`on`:
// "floor" or the deck's ID). The overview counts decks.
// Levels (levels.14, .17): every level as the domain's levels() finds it, the floor first: its height, name, deck IDs
// and cut, in the listing and the overview alike, whatever the region (Claude's edits land at the floor; `on` reaches
// a level's deck).
// The underlay (import.08, .11): its rectangle from underlayRect, its scale as stored and whether it was scaled, in
// the listing and the overview alike, null without one; never its picture data (AC-10). The overview's bounds stay
// the joints'.
// Stairs (stairs.20): each stair object adds its line (stair-lines.ts); furniture leaves the field out.
// Columns (pillars.15, .34): each column as columnOf sees it, its centre, size, rotation, range (wallRange) and the
// walls whose line it sits in (null when free), the deck it stands on (`on`) and the deck it reaches up to (`top`), each
// left out when there is none (pillars.48); with a region, those whose body touches it; left out when there are
// none. Their wall rows, their joints and a free column's hole stay out of walls, joints and the rooms' holes (and
// their counts), so the wall tools never reach them from here. A blocked zone names a column that blocks it.
// Sheets (sheetset): the list as printed (sheet-lines.ts), whatever the region, in the listing and the overview alike;
// never a report's text, as this is every edit's reply (sheetset.21). `fields` holds the set's settings too, north among them.
// Sections (AC-11): their lines (section-lines.ts), whatever the region, in the listing and the overview alike; left out when none.

export type { AreaSummary, Blocked, DormerSummary, DrawingOverview, DrawingSummary, Region, RoofSummary, RoofWindowSummary, RoomSummary, StateSummary, XY } from "./drawing-types";
export { AREA_ABOVE_HEIGHT, MAX_LISTED_WALLS, xy } from "./drawing-parts";
export { warningsOf } from "./drawing-pieces";
export { WORD_OF_FALLS } from "./drawing-roof";

export function summarize(project: ProjectSummary, doc: Document, region?: Region): DrawingSummary | DrawingOverview {
  const rooms = zones(doc);
  const orphans = orphanLabelIds(doc);
  const columnIds = sortedIds(doc.walls).filter((id) => doc.walls[id]?.column === true);
  const columnJoints = new Set(columnIds.flatMap((id) => [doc.walls[id]?.a, doc.walls[id]?.b]));
  const wallIds = sortedIds(doc.walls).filter((id) => doc.walls[id]?.column === false);
  const jointIds = sortedIds(doc.joints).filter((id) => !columnJoints.has(id));
  const counts: DrawingCounts = {
    walls: wallIds.length,
    joints: jointIds.length,
    rooms: rooms.length,
    labels: Object.keys(doc.zoneLabels).length,
    unplacedLabels: orphans.length,
    objects: Object.keys(doc.objects).length,
    openings: Object.keys(doc.openings).length,
    dimensions: Object.keys(doc.dimensions).length,
    decks: deckViews(doc).length,
    columns: columnIds.length,
  };
  const states = statesOf(doc);
  const fields = fieldsOf(doc);
  const underlay = underlayOf(doc);
  const ceiling = round(ceilingHeight(doc), 3);
  const roof = roofSummary(doc);
  const outsideDefault = outsideOf(doc);
  const cut = round(cutHeight(doc), 3);
  const levelList = levels(doc).map((l): LevelSummary => ({ height: round(l.height, 3), name: l.name, decks: [...l.deckIds], cut: round(l.cut, 3) }));
  const sheets = { sheets: sheetLines(doc), ...(sheetListIsAutomatic(doc) ? { sheetsAutomatic: true as const } : {}) };
  const sectionRows = sectionLines(doc);
  const sections = sectionRows.length === 0 ? {} : { sections: sectionRows };
  const overview = (hint: string): DrawingOverview => ({
    project, units: "m", counts, layouts: states, bounds: boundsOf(doc), fields, underlay, ceiling, cut, levels: levelList, ...sheets, ...sections, hint,
  });
  if (region === undefined && counts.walls > MAX_LISTED_WALLS) {
    return overview(
      `Too large to list: ${counts.walls} walls (the limit is ${MAX_LISTED_WALLS}). Pass a region { min, max } to get_drawing to list part of it.`,
    );
  }

  const openings = openingsByWall(doc);
  const walls: WallSummary[] = [];
  for (const id of wallIds) {
    const w = doc.walls[id];
    const a = w ? doc.joints[w.a] : undefined;
    const b = w ? doc.joints[w.b] : undefined;
    if (!w || !a || !b) continue; // a valid document has none
    if (region && !touches([a, b], region)) continue;
    const thickness = round(w.thickness, 3);
    const top = halfWallTop(doc, id);
    const bottom = wallRange(doc, id)?.bottom ?? 0;
    const base = deckRefs(w).base;
    const held = openings.get(id);
    const off = offAxisAngle(doc, id);
    const slant = off > 0 && off <= 1 ? round(off, 2) : null;
    walls.push({
      id, a: w.a, b: w.b, from: xy(a), to: xy(b), length: round(Math.hypot(b.x - a.x, b.y - a.y), 3),
      ...(thickness === DEFAULT_WALL_THICKNESS ? {} : { thickness }),
      ...(base === null ? {} : { on: base }),
      ...(top === null ? {} : { top: round(top - bottom, 3) }),
      ...(slant === null ? {} : { angle: slant }),
      ...(held === undefined ? {} : { openings: held }),
      ...sidesSummary(w),
    });
  }
  if (region && walls.length > MAX_LISTED_WALLS) {
    return overview(`The region holds ${walls.length} walls (the limit is ${MAX_LISTED_WALLS}): narrow it.`);
  }
  const joints = jointIds.flatMap((id) => {
    const j = doc.joints[id];
    return j && (!region || inside(j, region)) ? [{ id, at: xy(j) }] : [];
  });
  const labelOf = (id: string): LabelSummary => {
    const l = doc.zoneLabels[id];
    const walls = l ? roomWallsOf(l) : null;
    return { id, name: l?.name ?? "", finish: l?.finish ?? null, ...(walls ? { walls } : {}) };
  };
  const free = freeFloorByRoom(doc, states);
  const areasIn = areasByRoom(doc);
  const listedRooms = rooms
    .filter((z) => !region || touches(z.face.ring, region))
    .map((z): RoomSummary => {
      const freeFloor = free.get(z.face.key);
      // A free column's hole is listed under columns (pillars.34); zone holes follow the face's order.
      const holes = z.holes.filter((_, i) => z.face.holes[i]?.column !== true);
      const named = areasIn.get(z.face.key) ?? [];
      const above = z.area === null ? null : areaAbove(doc, z.face.key, AREA_ABOVE_HEIGHT);
      return {
        labels: z.labelIds.map(labelOf),
        ...(named.length === 0 ? {} : { areas: named }),
        area: z.area === null ? null : area(z.area),
        ...(above === null ? {} : { areaAbove150: area(above) }),
        ...(z.unavailable === null ? {} : { note: z.unavailable }),
        outline: z.face.ring.map(xy),
        ...(z.floor === null ? {} : { floor: z.floor.map(xy) }),
        ...(holes.length === 0 ? {} : {
          holes: holes.map((h) => ({ outline: h.outline.map(xy), ...(h.footprint === null ? {} : { floor: h.footprint.map(xy) }) })),
        }),
        ...(freeFloor === undefined ? {} : { freeFloor }),
      };
    });
  const unplacedLabels = orphans.flatMap((id) => {
    const l = doc.zoneLabels[id];
    return l && (!region || inside(l.at, region)) ? [{ id, name: l.name, at: xy(l.at), finish: l.finish }] : [];
  });
  const unplacedAreas = (areasIn.get(null) ?? []).filter((a) => !region || inside({ x: a.centre[0], y: a.centre[1] }, region));
  const dimensions = dimensionsOf(doc, region);
  const columns = columnsOf(doc, columnIds, region);
  const objects = objectsOf(doc, states, region);
  const listedObjects = new Set(objects.map((o) => o.id));
  const listedWalls = new Set(walls.map((w) => w.id));
  const listed = (ref: ZoneRef): boolean => {
    switch (ref.table) {
      case "placements": return listedObjects.has(doc.placements[ref.id]?.object ?? "");
      case "openings": return listedWalls.has(doc.openings[ref.id]?.wall ?? "");
      case "roofWindows": {
        const at = roofWindowView(doc, ref.id)?.at;
        return at !== undefined && (!region || inside(at, region));
      }
      default: return assertNever(ref);
    }
  };
  const layouts = states.map((s): LayoutSummary => ({ ...s, blocked: blockedIn(doc, s.id, listed) }));
  return {
    project, units: "m", counts, layouts, walls, joints, rooms: listedRooms, unplacedLabels, ...(unplacedAreas.length === 0 ? {} : { unplacedAreas }), objects, decks: decksOf(doc, region),
    ...(columns.length === 0 ? {} : { columns }),
    ...(dimensions.length === 0 ? {} : { dimensions }),
    fields,
    underlay,
    ceiling,
    ...(roof ? { roof } : {}),
    ...(outsideDefault ? { outside: outsideDefault } : {}),
    cut,
    levels: levelList,
    ...sheets,
    ...sections,
  };
}
