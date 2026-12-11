import type { Point } from "@fm/protocol";
import { dormerViews, OPENING_KINDS, dressingOf, stairRuleOf, roofParts, sideFinishes, ceilingOver, deckViews, flightHandrails, kindOf, floorRings, guardRuns, footprintQuad, geometryOf, halfWallTop, hasGlass, openingOutline, openingRange, spiralRails, stairBase, stemTopOver, chimneyTop, wallOutlines, wallRange, zones, type Document } from "@fm/domain";
import { patternShows } from "../view/finish/geometry";
import { deckFinishes, roomFinishes, spanFinishes } from "../view/finish/rooms";
import type { FinishGeometry } from "../view/finish/geometry";
import { flipPoses, type Flip } from "../view/flip-poses";
import { parkedBox } from "../view/opening-parts";
import { objectArms, shapedFill } from "../view/shapes";
import { jointCaps } from "./joint-caps";
import { MIN_SPACING_3D } from "./pattern-faces";
import type { Dressing3d, FloorItem, Item3d, Opening3d, Point3 } from "./types";

/** The least gap drawn. */
const MIN_GAP = 0.1;

/** A floor's pattern in 3D: its lines and shapes when the spacing is at least MIN_SPACING_3D, else none (finishes.12). */
function patternOf(g: FinishGeometry | null): Pick<FloorItem, "lines" | "shapes"> {
  if (!g || !patternShows(g, MIN_SPACING_3D)) return { lines: [], shapes: [] };
  return { lines: g.lines, shapes: g.shapes.map((s) => ({ ring: s.points, holes: s.holes, color: s.color })) };
}

/**
 * The wall's doors and windows along it, with the domain's opening heights (levels.05); `spans`, each door's span floor;
 * `deckTop`, the finish of the deck the wall stands on, which a door there shows (sills.03: a loft has no rooms).
 */
function openings3d(doc: Document, wall: string, spans: ReadonlyMap<string, FinishGeometry>, deckTop: FinishGeometry | null): Opening3d[] {
  const out: Opening3d[] = [];
  for (const o of Object.values(doc.openings).filter((x) => x.wall === wall).sort((a, b) => a.offset - b.offset || a.sill - b.sill)) { // stacked ones bottom up
    const g = geometryOf(doc, o);
    const range = openingRange(doc, o.id);
    if (g === null || range === null) continue;
    if (range.top - range.bottom < MIN_GAP - 1e-9) continue;
    const span = spans.get(o.id) ?? (OPENING_KINDS[o.kind].fromFloor ? deckTop ?? undefined : undefined);
    const floor = span ? { color: span.fill.color, ...patternOf(span) } : null; // the room's floor through the doorway (thresholds.01)
    const dressing = dressing3d(doc, o.id, range.bottom - o.sill);
    const head = o.head === "ceiling" ? sloped(doc, o.id, g.start, g.end, range.bottom - o.sill) : null;
    out.push({ start: g.start, end: g.end, thickness: g.thickness, bottom: range.bottom, top: range.top, glass: hasGlass(o), floor, kind: o.kind, glazed: o.glazed, hinge: g.hinge, parked: parkedBox(o, g), ...(dressing ? { dressing } : {}), ...(head ? { head } : {}) });
  }
  return out;
}

/**
 * A To ceiling window's top from the domain's outline (gablewin.07, .15), on the centre line from `start` to `end`,
 * heights over the wall's bottom `base` made absolute; a collapsed end at the sill. Null when the top is level.
 */
function sloped(doc: Document, openingId: string, start: Point, end: Point, base: number): Point3[] | null {
  const outline = openingOutline(doc, openingId);
  const [from, to, ...top] = outline ?? [];
  if (!from || !to || top.length === 0) return null;
  const line = [...(top[top.length - 1]?.t === from.t ? [] : [from]), ...[...top].reverse(), ...(top[0]?.t === to.t ? [] : [to])];
  if (line.every((p) => Math.abs(p.h - (line[0]?.h ?? 0)) < 1e-9)) return null;
  const width = to.t - from.t;
  return line.map((p) => {
    const k = width > 0 ? (p.t - from.t) / width : 0;
    return { x: start.x + (end.x - start.x) * k, y: start.y + (end.y - start.y) * k, z: Math.round((base + p.h) * 1000) / 1000 };
  });
}

/** A window's dressing with its heights over its wall's bottom `base` (hangings.04), or null when it has none. */
function dressing3d(doc: Document, openingId: string, base: number): Dressing3d | null {
  const d = dressingOf(doc, openingId);
  if (!d) return null;
  const { box, curtain } = d;
  return {
    ...(box ? { box: { quad: box.quad, bottom: base + box.bottom, top: base + box.top } } : {}),
    ...(curtain ? { curtain: { a: curtain.line[0], b: curtain.line[1], out: d.out, bottom: base + curtain.bottom, top: base + curtain.top } } : {}),
  };
}

const NO_PICK: ReadonlySet<string> = new Set();

/**
 * The 3D view's items for the viewed `state`: floors, walls, decks (shared by every layout), then the state's pieces.
 * During a `flip` the pieces take the plan's poses (heights.29); a piece in one layout only shows until the middle of
 * the flip, or from it. `selection` holds the selected placement and deck ids. With `finishes` (the viewer's switch),
 * a finished floor or deck top takes its colour and, from a spacing of 0.10 m, its pattern's lines and filled shapes
 * (shown.04, deck-floors.02). With `roof` the walls are clipped under the roof and its dormers; `cheeks` (default
 * `roof`) says a dormer's cheek is drawn, so no step is left under its edge (sweep.18).
 */
export type View3dOptions = { flip?: Flip | null; selection?: ReadonlySet<string>; finishes?: boolean; roof?: boolean; cheeks?: boolean };

export function view3dItems(doc: Document, state: string, options: View3dOptions = {}): Item3d[] {
  const { flip = null, selection = NO_PICK, finishes = false, roof = false, cheeks = roof } = options;
  const out: Item3d[] = [];
  const finished = new Map(finishes ? roomFinishes(doc).map((r) => [r.room, r.geometry]) : []);
  const decked = new Map(finishes ? deckFinishes(doc).map((d) => [d.id, d.geometry]) : []);
  const spanned = new Map(finishes ? spanFinishes(doc).map((s) => [s.id, s.geometry]) : []);
  for (const z of zones(doc)) {
    const { outer, holes } = floorRings(z);
    const g = finished.get(z.face.key);
    out.push({ item: "floor", room: z.face.key, ring: outer, holes, color: g?.fill.color ?? null, ...patternOf(g ?? null) });
  }
  const caps = jointCaps(doc);
  const { parts } = roofParts(doc); // none under a flat ceiling or with no floor walls: nothing to clip under
  const ceilingPlanes = parts.length > 0 ? parts.map((p) => p.plane) : null; // roofs.16, every part's (attic.20)
  // The dormers' ceilings (dormers.12); with the roof drawn, its cheeks stand at the walls' steps (sweep.18).
  const raised = dormerViews(doc).map((v) => ({ ring: v.rect, plane: v.plane, cheeks }));
  for (const [wall, outline] of wallOutlines(doc)) {
    const range = wallRange(doc, wall);
    const planes = doc.walls[wall]?.top === "ceiling" ? ceilingPlanes : null;
    const row = doc.walls[wall];
    const [a, b] = [doc.joints[row?.a ?? ""], doc.joints[row?.b ?? ""]];
    const len = a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
    const left = a && b && len > 0 ? { x: -(b.y - a.y) / len, y: (b.x - a.x) / len } : { x: 0, y: 0 }; // a→b turned a quarter left
    const sides = finishes ? sideFinishes(doc, wall) : null; // what each side shows (inherit.01), behind the Finishes switch as floors are (surfaces step 03)
    if (range) out.push({ item: "wall", wall, outline, bottom: range.bottom, top: range.top, full: halfWallTop(doc, wall) === null, openings: openings3d(doc, wall, spanned, decked.get(row?.base ?? "") ?? null), caps: caps.get(wall) ?? [], planes, left, sides, ...(planes && raised.length > 0 ? { raised } : {}) });
  }
  for (const d of deckViews(doc)) {
    const g = decked.get(d.id) ?? null;
    const finish = g ? { color: g.fill.color, ...patternOf(g) } : null; // its top in its finish (deck-floors.02)
    out.push({ item: "deck", deck: d.id, fills: d.fills, edges: d.edges, bottom: d.range.bottom, top: d.range.top, selected: selection.has(d.id), finish });
  }
  guardRuns(doc).forEach((run, i) => (run.state === null || run.state === state) && out.push({ item: "guard", key: `${run.deck ?? run.object ?? ""}/${i}`, kind: run.kind, a: run.a, b: run.b, bottom: run.bottom, top: run.top }));
  const placementIn = (objectId: string, stateId: string): string | undefined =>
    Object.values(doc.placements).find((p) => p.object === objectId && p.state === stateId)?.id;
  for (const pose of flipPoses(doc, flip ?? { from: state, to: state, t: 0 })) {
    if (flip && ((pose.only === "from" && pose.e >= 0.5) || (pose.only === "to" && pose.e < 0.5))) continue;
    const placement = placementIn(pose.objectId, pose.only === "from" || flip === null ? (flip?.from ?? state) : flip.to);
    if (placement === undefined) continue;
    const object = doc.objects[pose.objectId];
    const arms = objectArms(object); // an `L`'s, which its ring and parts take (catalog.17)
    const ring = shapedFill(pose.kind, pose.w, pose.d, pose.at, pose.rotation, footprintQuad(pose.at, pose.w, pose.d, pose.rotation), arms);
    const base = stairBase(doc, placement); // above the bottom only for a stair starting at a deck's edge (stairs.49)
    const options = object?.options; // what the parts add (library.10)
    const handrails = flightHandrails(doc).get(pose.objectId) ?? [];
    const rails = spiralRails(doc).get(pose.objectId);
    const smoke = roof && kindOf(pose.kind)?.flue != null; // a smoke way with the roof drawn rises through it (chimney.05, .08)
    const stemTop = smoke ? chimneyTop(doc, pose.centre) : hasStem(pose.kind) ? stemTopOver(doc, pose.kind, pose.centre, pose.top) : stairRuleOf(pose.kind)?.body === "rungs" ? ceilingOver(doc, ring) : undefined;
    out.push({
      item: "piece", placement, object: pose.objectId, objectKind: pose.kind, config: pose.config, ring, centre: pose.centre, rotation: pose.rotation,
      w: pose.w, d: pose.d, bottom: pose.bottom, top: pose.top, ...(base !== null && base > pose.bottom + 1e-9 ? { base } : {}),
      ...(object?.riser === undefined ? {} : { riser: object.riser }), ...(options === undefined ? {} : { options }), ...(object?.colour === undefined ? {} : { colour: object.colour }), ...(arms === undefined ? {} : { arms }), ...(handrails.length === 0 ? {} : { handrails }), ...(rails === undefined ? {} : { spiralRails: rails }), ...(stemTop === undefined ? {} : { stemTop }), ...(smoke ? { stemCap: true as const } : {}), selected: selection.has(placement),
    });
  }
  return out;
}

/** Whether a kind draws a stem up to what is over it (lights.16): a stove's flue, a ceiling light's or a fan's rod. */
const hasStem = (kind: string): boolean => {
  const k = kindOf(kind);
  return (k !== null && k.flue !== null) || k?.light === "ceiling" || k?.light === "fan";
};

