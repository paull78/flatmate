import { describe, expect, it } from "vitest";
import { footprints, quadCentre, type Command, type Document, type Point } from "@fm/domain";
import { ghostPrimitives, objectsLayer } from "../src/view/objects-layer";
import { linearCords } from "../src/view/symbols/lights";
import { CANVAS_STYLE } from "../src/view/plan-style";
import { floorView } from "../src/view/plan-view";
import type { Primitive } from "../src/view/scene-types";
import { clearRoomDoc, withCommands } from "./builders";

// Lights on the plan (lights.03; lights step 02, AC-01): a light wholly above the cut keeps its symbol, a circle with
// a cross, in thin solid lines inside its dashed outline; across the cut it draws as any piece. A cooker hood above the
// cut still draws its dashed outline alone. A 3 × 3 m clear room under a 2.50 m ceiling; the cut at 1.20 m.

const place = (kind: string, preset?: string): Command => ({
  type: "placeObject", deck: null, opId: "p", state: "s0", object: { kind, ...(preset ? { preset } : {}) }, at: { x: 1.6, y: 1.6 }, rotation: 0,
});
const room = (...cmds: Command[]): Document => withCommands(clearRoomDoc(3, 3, "c"), ...cmds);
const layer = (doc: Document): readonly Primitive[] => objectsLayer(doc, floorView(doc, "s0"), CANVAS_STYLE, "", 80);
/** The piece's footprint centre (a placement's `at` is its back edge's middle). */
const centreOf = (doc: Document): Point => quadCentre(footprints(doc).get(Object.keys(doc.placements)[0] ?? "") ?? []) ?? { x: Number.NaN, y: Number.NaN };
const near = (p: Point, c: Point, r: number): boolean => Math.hypot(p.x - c.x, p.y - c.y) <= r + 1e-6;
/** The primitives lying within `r` of `c`. */
const within = (lines: readonly Primitive[], c: Point, r: number): Primitive[] =>
  lines.filter((p) => (p.kind === "segment" ? near(p.a, c, r) && near(p.b, c, r) : p.kind === "arc" ? near(p.center, c, r) : false));
const solid = (p: Primitive): boolean => p.kind === "segment" && p.dash === undefined;
const dashed = (p: Primitive): boolean => p.kind === "segment" && p.dash !== undefined;
/** The cross: two solid segments through `c`. */
/** A round outline above the cut: every other side of its ring, solid (lightlook.07), both ends on its circle. */
const onRing = (lines: readonly Primitive[], c: Point, r: number): Primitive[] =>
  lines.filter((p) => p.kind === "segment" && p.dash === undefined && [p.a, p.b].every((q) => Math.abs(Math.hypot(q.x - c.x, q.y - c.y) - r) < 1e-6));
const crossAt = (lines: readonly Primitive[], c: Point): Primitive[] =>
  lines.filter((p) => p.kind === "segment" && p.dash === undefined && Math.abs((p.a.x + p.b.x) / 2 - c.x) < 1e-6 && Math.abs((p.a.y + p.b.y) / 2 - c.y) < 1e-6);

describe("a ceiling light on the plan", () => {
  it("above the cut, draws its outline as every other side with a solid circle and cross inside", () => {
    const doc = room(place("ceilingLight", "Flush"));
    const c = centreOf(doc);
    const lines = within(layer(doc), c, 0.18);
    expect(onRing(lines, c, 0.175).length).toBeGreaterThan(8); // the round outline, every other side
    expect(lines.filter((p) => p.kind === "arc" && near(p.center, c, 0) && p.radius < 0.175)).toHaveLength(1);
    expect(crossAt(lines, c)).toHaveLength(2);
  });

  it("across the cut (1.00–1.12), draws its outline and symbol solid", () => {
    const lowered: Command = { type: "setObjectSize", objectId: "p/o0", w: 0.35, d: { standard: 0.35 }, h: { standard: 0.12 }, z: { standard: 1 } };
    const doc = room(place("ceilingLight", "Flush"), lowered);
    const c = centreOf(doc);
    const lines = within(layer(doc), c, 0.18);
    expect(lines.some(dashed)).toBe(false);
    expect(lines.filter(solid).length).toBeGreaterThan(8);
    expect(crossAt(lines, c)).toHaveLength(2);
  });

  it("its ghost above the cut has the same circle and cross", () => {
    const g = { kind: "ceilingLight", config: "standard", w: 0.35, d: 0.35, at: { x: 1, y: 1.175 }, rotation: 0, fits: true };
    const lines = ghostPrimitives(g, true);
    expect(lines.some((p) => p.kind === "arc")).toBe(true);
    expect(crossAt(lines, { x: 1, y: 1 })).toHaveLength(2);
  });
});

describe("a ceiling fan on the plan", () => {
  it("above the cut, draws its outline as every other side with a solid hub and five blades inside", () => {
    const doc = room({ type: "placeObject", deck: null, opId: "p", state: "s0", object: { kind: "ceilingFan", preset: "Standard" }, at: { x: 1.6, y: 2.26 }, rotation: 0 });
    const c = centreOf(doc);
    const lines = within(layer(doc), c, 0.67);
    const ring = onRing(lines, c, 0.66);
    expect(ring.length).toBeGreaterThan(8);
    expect(lines.filter((p) => p.kind === "arc" && near(p.center, c, 1e-6))).toHaveLength(1); // the hub
    expect(lines.filter(solid).length - ring.length).toBe(15); // five blades of three lines
  });
});

describe("a track light on the plan", () => {
  it.each([["120", 3], ["60", 2], ["200", 5]] as const)("Track %s draws a line and %s spots inside its dashed outline", (preset, spots) => {
    const doc = room({ type: "placeObject", deck: null, opId: "p", state: "s0", object: { kind: "trackLight", preset }, at: { x: 1.6, y: 1.6 }, rotation: 0 });
    const c = centreOf(doc);
    const lines = within(layer(doc), c, 1.01);
    expect(lines.filter((p) => p.kind === "arc")).toHaveLength(spots);
    expect(lines.filter(solid)).toHaveLength(1); // the rail's line
  });
});

describe("a linear pendant on the plan (lightlook step 01, AC-03)", () => {
  it("its cords are a sixth of its length in from each end", () => {
    expect(linearCords(1.2).map((x) => Math.round(x * 1e9) / 1e9)).toEqual([-0.4, 0.4]);
    expect(linearCords(0.9).map((x) => Math.round(x * 1e9) / 1e9)).toEqual([-0.3, 0.3]);
  });

  it("a 1.20 m one draws a line along it and a circle and cross at each cord, inside its dashed outline", () => {
    const doc = room({ type: "placeObject", deck: null, opId: "p", state: "s0", object: { kind: "linearPendant", preset: "120" }, at: { x: 1.6, y: 1.6 }, rotation: 0 });
    const c = centreOf(doc);
    const lines = within(layer(doc), c, 0.61);
    expect(lines.some(dashed)).toBe(true);
    const arcs = lines.filter((p) => p.kind === "arc");
    expect(arcs).toHaveLength(2);
    const centres = arcs.flatMap((p) => (p.kind === "arc" ? [p.center] : []));
    expect(centres.map((p) => Math.round(Math.abs(p.x - c.x) * 1e6) / 1e6)).toEqual([0.4, 0.4]);
    for (const p of centres) expect(crossAt(lines, p)).toHaveLength(2);
    expect(lines.filter(solid)).toHaveLength(5); // the line and two crosses of two
  });
});

describe("a floor lamp on the plan", () => {
  it("across the cut, draws its outline and its circle and cross solid", () => {
    const doc = room({ type: "placeObject", deck: null, opId: "p", state: "s0", object: { kind: "floorLamp" }, at: { x: 1.6, y: 1.8 }, rotation: 0 });
    const c = centreOf(doc);
    const lines = within(layer(doc), c, 0.21);
    expect(lines.some(dashed)).toBe(false);
    expect(lines.filter((p) => p.kind === "arc")).toHaveLength(1);
    expect(crossAt(lines, c)).toHaveLength(2);
  });
});

describe("a cooker hood above the cut", () => {
  it("still draws its dashed outline alone", () => {
    const doc = room(place("cookerHood", "Chimney"));
    const c = centreOf(doc);
    const lines = within(layer(doc), c, 0.5);
    expect(lines.length).toBeGreaterThan(0);
    expect(lines.every(dashed)).toBe(true);
  });
});
