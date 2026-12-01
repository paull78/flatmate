import { describe, expect, it } from "vitest";
import { footprintQuad, footprints, quadCentre, type Command, type Document, type Point } from "@fm/domain";
import { flipObjectsLayer, ghostPrimitives, objectsLayer } from "../src/view/objects-layer";
import { CANVAS_STYLE } from "../src/view/plan-style";
import { floorView } from "../src/view/plan-view";
import type { Primitive } from "../src/view/scene-types";
import { shapedFill } from "../src/view/shapes";
import { clearRoomDoc, withCommands } from "./builders";

// A round piece above the cut (lightlook.07; lightlook step 04, AC-08): its outline is every other side of its ring, as a
// seat's hidden line (pieces.14), since a dash restarting on each short side reads as solid; a rectangle keeps the dash.
// A 3 × 3 room under the default 2.50 m ceiling, so a hung light (1.70–2.50) is wholly above the 1.20 m cut.

const place = (kind: string, preset: string, at: Point): Command => ({ type: "placeObject", deck: null, opId: "p", state: "s0", object: { kind, preset }, at, rotation: 0 });
const room = (...cmds: Command[]): Document => withCommands(clearRoomDoc(3, 3, "c"), ...cmds);
const centreOf = (doc: Document): Point => quadCentre(footprints(doc).get(Object.keys(doc.placements)[0] ?? "") ?? []) ?? { x: Number.NaN, y: Number.NaN };
/** The outline's segments: both ends on the footprint's ellipse of radius `r` about `c`. */
const outline = (lines: readonly Primitive[], c: Point, r: number): Extract<Primitive, { kind: "segment" }>[] =>
  lines.flatMap((p) => (p.kind === "segment" && [p.a, p.b].every((q) => Math.abs(Math.hypot(q.x - c.x, q.y - c.y) - r) < 1e-6) ? [p] : []));

const GLOBE = 0.3;
const sides = shapedFill("globePendant", GLOBE, GLOBE, { x: 0, y: 0 }, 0, footprintQuad({ x: 0, y: 0 }, GLOBE, GLOBE, 0)).length;

describe("a round piece above the cut", () => {
  it("draws every other side of its ring, with no dash, on the placed piece", () => {
    const doc = room(place("globePendant", "Globe", { x: 1.5, y: 1.65 }));
    const c = centreOf(doc);
    const ring = outline(objectsLayer(doc, floorView(doc, "s0"), CANVAS_STYLE, "", 80), c, GLOBE / 2);
    expect(sides).toBeGreaterThan(8);
    expect(ring).toHaveLength(Math.ceil(sides / 2));
    expect(ring.every((p) => p.dash === undefined)).toBe(true);
  });

  it("draws the same on the Object tool's ghost and during a flip", () => {
    const c = { x: 1, y: 1 };
    const ghost = outline(ghostPrimitives({ kind: "globePendant", config: "standard", w: GLOBE, d: GLOBE, at: { x: 1, y: 1 + GLOBE / 2 }, rotation: 0, fits: true }, true), c, GLOBE / 2);
    expect(ghost).toHaveLength(Math.ceil(sides / 2));
    expect(ghost.every((p) => p.dash === undefined)).toBe(true);
    const doc = room(place("globePendant", "Globe", { x: 1.5, y: 1.65 }));
    const flipped = outline(flipObjectsLayer(doc, floorView(doc, "s0").level, { from: "s0", to: "s0", t: 0.5 }), centreOf(doc), GLOBE / 2);
    expect(flipped).toHaveLength(Math.ceil(sides / 2));
    expect(flipped.every((p) => p.dash === undefined)).toBe(true);
  });

  it("a rectangle above the cut keeps its dash", () => {
    const doc = room(place("trackLight", "120", { x: 1.5, y: 1.55 }));
    const dashed = objectsLayer(doc, floorView(doc, "s0"), CANVAS_STYLE, "", 80).filter((p) => p.kind === "segment" && p.dash !== undefined);
    expect(dashed).toHaveLength(4);
  });
});
