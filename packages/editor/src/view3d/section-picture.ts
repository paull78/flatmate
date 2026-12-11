import { add, boxOf, ceilingHeight, distance, highSide, roofBox, roofOf, roofOutline, roofParts, scale, sectionLabel, segmentIntersection, shown, signedArea, roofWindowViews, dormerViews, type Document, type Section } from "@fm/domain";
import { dormerHole, dormerSlabRing } from "./dormer-faces";
import type { Point } from "@fm/protocol";
import type { Bounds } from "../view/picture";
import type { PlanStyle } from "../view/plan-style";
import type { Primitive } from "../view/scene-types";
import { view3dItems } from "./items";
import { sectionBeyond } from "./section-beyond";
import { acrossOf, alongOf, clipRing, lineInside, SECTION_BAND, sectionCut, sectionFrame, stripSides, type SectionFrame, type SectionRoof } from "./section-cut";
import { ceilingAt, sectionPlanes, type SectionRaised } from "./section-roof";
import type { DeckItem, Ring } from "./types";
import { uniqueSorted } from "./wall-faces";
import { memberCuts } from "./section-members";
import { memberBoxes } from "./structure-faces";
import { STYLE_3D } from "./style";

// A section's picture (AC-05 to AC-08), from the document alone, for one layout: on screen, on paper and for Claude. In
// metres with x along the line and y up; sizes in drawing units, as a plan's picture, so `zoom` turns them into metres.
//
//         A–A · Day                    the title: returned apart, as a sheet prints its own band name
//       ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓
//       ██               ██ ── +2.50   the ceiling's band, above the ceiling
//       ██               ██
//       ██      ▒▒▒      ██
//       ██      ▒▒▒      ██ ── ±0.00   the floor's band, below 0.00
//       ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓


const ON = 1e-6; // a line this near a dormer's side runs along it
/** The picture's text and shapes in drawing order, and its title. */
export type SectionPicture = { primitives: readonly Primitive[]; title: Extract<Primitive, { kind: "text" }> };

/**
 * m past the line's ends and the bands, for sectionBounds: room for the heights, not the title, which a sheet leaves out.
 * The widest height, "+10.00", reaches 11.4 mm past the line on paper: inside these metres from 1:100, and at 1:200 past
 * them but inside a sheet's 5 mm inset.
 */
const ROOM = { left: 0.1, right: 1.3, below: 0.1, above: 0.1 };

/** Whether the plane passes through a deck, or any of it lies in the strip. */
function seesDeck(frame: SectionFrame, depth: number | null, deck: DeckItem): boolean {
  const sides = stripSides(frame, depth);
  return deck.fills.some((f) => lineInside(frame, [f.ring, ...f.holes]).length > 0 || Math.abs(signedArea(sides.reduce<Ring>((ring, keep) => clipRing(ring, keep), f.ring))) > 1e-9);
}

/** A height as the side of the picture shows it. */
const heightText = (z: number): string => (z === 0 ? "±0.00" : `+${shown(z)}`);

/** A plain line at each height and its value past it; values too close for their text stack upward, lines stay true. */
function heights(zs: readonly number[], length: number, style: PlanStyle, zoom: number): Primitive[] {
  const { heightGap, heightLength, heightLine, heightSize, heightText: ink, heightTextGap, heightWidth } = style.section;
  const x0 = length + heightGap / zoom;
  const x1 = x0 + heightLength / zoom;
  let last = Number.NEGATIVE_INFINITY;
  return zs.flatMap((z): Primitive[] => {
    const y = Math.max(z, last + heightSize / zoom);
    last = y;
    return [
      { kind: "segment", a: { x: x0, y: z }, b: { x: x1, y: z }, width: { px: heightWidth }, color: heightLine, cap: "butt" },
      { kind: "text", text: heightText(z), at: { x: x1 + heightTextGap / zoom, y }, size: heightSize, color: ink, align: "left", rotation: 0, font: style.font },
    ];
  });
}

/**
 * The section of `doc` in `layout`: what lies past the cut, far to near, then the cut, the two bands and the heights, with
 * the title apart. `zoom` is drawing units per metre: screen pixels on the canvas, paper millimetres in an export.
 */
export function sectionPicture(doc: Document, section: Section, layout: string, style: PlanStyle, zoom: number): SectionPicture {
  const frame = sectionFrame(section);
  // Smoke ways through the roof (chimney.05); walls beyond in their finishes, in every style (surfaces step 13); no
  // cheeks drawn, so the walls keep their steps (sweep.18).
  const items = view3dItems(doc, layout, { finishes: true, roof: true, cheeks: false });
  const ceiling = ceilingHeight(doc);
  const roof = sectionRoofOf(doc, frame); // under a slope (roofs.14)
  const members = memberBoxes(doc, STYLE_3D); // the roof's structure, cut and beyond (rafters.04)
  const onLine = roof ? ceilingsInside(doc, frame, roof) : [ceiling];
  const tops = items.flatMap((item) => (item.item === "deck" && seesDeck(frame, section.depth, item) ? [item.top] : []));
  const { titleColor, titleGap, titleSize } = style.section;
  return {
    primitives: [...sectionBeyond(frame, section.depth, items, style, roof?.planes ?? null, zoom, members, roof?.raised ?? []), ...sectionCut(frame, items, ceiling, style, roof), ...memberCuts(frame, members, style.section.cut), ...heights(uniqueSorted([0, ...tops, ...onLine].map((v) => Math.round(v * 1000) / 1000)), frame.length, style, zoom)],
    title: {
      kind: "text",
      text: `${sectionLabel(section.id)} · ${doc.states[layout]?.name ?? layout}`,
      at: { x: 0, y: highSide(doc) + SECTION_BAND + (titleGap + titleSize / 2) / zoom },
      size: titleSize,
      color: titleColor,
      align: "left",
      rotation: 0,
      font: style.font,
      style: "bold",
    },
  };
}

/**
 * The ceiling's heights the line meets inside the walls' box: at each stretch's ends and where it crosses a crease (the
 * eaves and the ridge across a gable, the hips across a hipped end, the low and high walls along a shed), not past the
 * walls, where the slope runs on; clipped to the box, not the outline, so the marks stay inside the walls (roofs.14).
 */
function ceilingsInside(doc: Document, frame: SectionFrame, roof: SectionRoof): number[] {
  const box = roofBox(doc);
  if (!box) return [];
  const rect = [{ x: box.minX, y: box.minY }, { x: box.maxX, y: box.minY }, { x: box.maxX, y: box.maxY }, { x: box.minX, y: box.maxY }];
  // A dormer's, where the line enters and leaves its rectangle, its front and back (dormers.12).
  const raisedHeights = roof.raised.flatMap((r) => {
    const xs = r.ring.flatMap((p, i) => {
      const q = r.ring[(i + 1) % r.ring.length] ?? p;
      if (Math.abs(p.y) <= ON) return [p.x];
      return p.y * q.y < 0 ? [p.x + (p.y / (p.y - q.y)) * (q.x - p.x)] : [];
    });
    return xs.length === 0 ? [] : [Math.min(...xs), Math.max(...xs)].map((x) => r.plane.a + r.plane.b * x);
  });
  return [...lineInside(frame, [rect]).flatMap(([lo, hi]) => [lo, hi, ...roof.breaks.filter((x) => x > lo && x < hi)].map((x) => ceilingAt(roof.planes, x))), ...raisedHeights];
}

/**
 * The x of each crease the line crosses, sorted, once each: hips and a ridge meeting at one point give one break. A line
 * along a crease (an overlap) has no break there: the ceiling is straight along it.
 */
function creaseBreaks(doc: Document, frame: SectionFrame): number[] {
  const end = add(frame.origin, scale(frame.dir, frame.length));
  const xs = roofParts(doc).creases.flatMap((c) => {
    const hit = segmentIntersection(frame.origin, end, c.a, c.b);
    return hit.kind === "point" ? [alongOf(frame, hit.point)] : [];
  });
  return xs.sort((a, b) => a - b).filter((x, i, all) => i === 0 || x - (all[i - 1] ?? x) > 1e-9);
}

/**
 * The roof's parts' planes in the section's frame, the stretches of the line under the roof and where it crosses a
 * crease, or null under a flat ceiling.
 */
function sectionRoofOf(doc: Document, frame: SectionFrame): SectionRoof | null {
  if (roofOf(doc).shape === "flat") return null;
  const edge = roofOutline(doc);
  if (edge.length === 0) return null;
  // The roof's band breaks over the roof windows the line crosses (roofwin.08): they are holes in its outline.
  const windows = roofWindowViews(doc).map(({ rect: r }) => [{ x: r.minX, y: r.minY }, { x: r.maxX, y: r.minY }, { x: r.maxX, y: r.maxY }, { x: r.minX, y: r.maxY }]);
  const planes = sectionPlanes(frame, roofParts(doc).parts.map((p) => p.plane));
  // A dormer cuts the main slab as a window does, out past its front, and its own slab and plane take over (dormers.12).
  const dormers = dormerViews(doc);
  // Grown by a micrometre: a line along a cheek takes the dormer's band, its side being the higher, as the cut does.
  const ringOf = (b: { minX: number; minY: number; maxX: number; maxY: number }): Point[] => [{ x: b.minX - ON, y: b.minY - ON }, { x: b.maxX + ON, y: b.minY - ON }, { x: b.maxX + ON, y: b.maxY + ON }, { x: b.minX - ON, y: b.maxY + ON }];
  const holes = dormers.map((v) => ringOf(dormerHole(v, edge)));
  const overhang = roofOf(doc).overhang;
  const raised = dormers.flatMap((v): SectionRaised[] => sectionPlanes(frame, [v.plane]).map((plane) => ({ plane, ring: v.rect.map((p) => ({ x: alongOf(frame, p), y: acrossOf(frame, p) })), slab: lineInside(frame, [ringOf(boxOf(dormerSlabRing(v, overhang)))]) })));
  return { planes, stretches: lineInside(frame, [edge, ...windows, ...holes]), windows: windows.flatMap((w) => lineInside(frame, [w])), breaks: creaseBreaks(doc, frame), raised };
}

/** What a section's picture takes up without its title, in metres, in any layout, so panes of one section align. */
export function sectionBounds(doc: Document, section: Section): Bounds {
  return {
    min: { x: -ROOM.left, y: -SECTION_BAND - ROOM.below },
    max: { x: distance(section.a, section.b) + ROOM.right, y: highSide(doc) + SECTION_BAND + ROOM.above }, // the highest ceiling (roofs.14)
  };
}
