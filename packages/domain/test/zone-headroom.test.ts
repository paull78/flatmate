import { describe, expect, it } from "vitest";
import type { Document, RoofWindow } from "../src/model";
import { clearanceWarnings, zoneBlocks } from "../src/queries/clearance";
import { useZones } from "../src/queries/footprints";
import { place, rectDoc, withDeck, withOpening } from "./helpers";
import { DORMER, roofed, withCeiling, withDormers } from "./roof-kit";

// Headroom per use (headuse.02, .04): the roof blocks a use zone that isn't wholly where the ceiling is its posture's
// height over the zone's surface, Stand 2.00 m, Sit 1.50 m (a kind you sit at), on the floor and on platforms, never
// on a loft. A warning, like a piece in the zone. Each blocked case is paired with the same piece just clear of it.

/** A 6 × 6 house (walls' box 0–6 × 0–6, inner faces 0.2 and 5.8) under a shed falling to −y at 30°, 1.20 m at the box. */
const SQRT3 = Math.sqrt(3);
const shed = (): Document => roofed(rectDoc(0.1, 0.1, 5.9, 5.9), { height: 1.2, shape: "shed", pitch: 30, falls: "-y", overhang: 0.3 });
/** Where the shed's ceiling is h: 1.20 + y·tan 30. */
const lineAt = (h: number): number => (h - 1.2) * SQRT3;
const L200 = lineAt(2);
const L150 = lineAt(1.5);

/** The roof's warnings in layout s0, as "<placement> <side>". */
const roofed_ = (doc: Document): string[] =>
  clearanceWarnings(doc, "s0").filter((w) => w.against.table === "ceilings").map((w) => `${w.zone.id} ${w.zone.table === "placements" ? w.zone.side : ""}`);

/** A piece of `kind` at x 3 facing −y, its front zone starting at y `low`: the offset is read from its zone, not assumed. */
function facing(doc: Document, object: string, kind: string, low: number, deck: string | null = null, x = 3): Document {
  const probe = place(doc, { object, kind, at: [x, 3], deck });
  const front = useZones(probe).get(`${object}/s0`)?.find((z) => z.side === "front")?.quad ?? [];
  const offset = 3 - Math.min(...front.map((p) => p.y));
  return place(doc, { object, kind, at: [x, low + offset], deck });
}
const wardrobe = (doc: Document, low: number, deck: string | null = null): Document => facing(doc, "w", "wardrobe", low, deck);

describe("a Stand zone (2.00 m)", () => {
  it("a wardrobe whose front zone crosses the 2.00 line is blocked by the roof; just inside it it is not (AC-01)", () => {
    expect(roofed_(wardrobe(shed(), L200 - 0.002))).toEqual(["w/s0 front"]);
    expect(roofed_(wardrobe(shed(), L200 + 0.001))).toEqual([]);
  });

  it("a sofa is Stand: its front zone between the lines is blocked", () => {
    expect(roofed_(facing(shed(), "s", "sofa", L150 + 0.01))).toEqual(["s/s0 front"]);
  });

  it("zoneBlocks names the roof", () => {
    const blocks = zoneBlocks(wardrobe(shed(), L200 - 0.1), "s0");
    expect(blocks.map((b) => b.blockers)).toEqual([[{ kind: "roof" }]]);
  });
});

describe("a Sit zone (1.50 m)", () => {
  it("a desk's front zone between the 1.50 and 2.00 lines is not blocked; across the 1.50 line it is (AC-02)", () => {
    const desk = (low: number): Document => facing(shed(), "d", "desk", low);
    expect(roofed_(desk(L150 + 0.001))).toEqual([]);
    expect(roofed_(desk(L150 - 0.002))).toEqual(["d/s0 front"]);
  });

  it("a table with chairs is Sit: its front zone between the lines is not blocked, across the 1.50 line it is", () => {
    const table = (low: number): Document => facing(shed(), "t", "seatedDining", low);
    expect(roofed_(table(L150 + 0.05))).toEqual([]);
    expect(roofed_(table(L150 - 0.05))).toEqual(["t/s0 front"]);
  });
});

describe("a bed's side zones are Sit (headuse.14, AC-09)", () => {
  it("a bed's side zone between the lines is not blocked; across the 1.50 line it is; a sofa's front zone there is", () => {
    // A bed turned 90°: its right side zone (0.60 deep) faces −y, the low side, its edge at y `low`.
    const bed = (low: number): Document => {
      const probe = place(shed(), { object: "b", kind: "bed", at: [3, 3], rotation: 90 });
      const lowest = Math.min(...(useZones(probe).get("b/s0") ?? []).flatMap((z) => z.quad.map((p) => p.y)));
      return place(shed(), { object: "b", kind: "bed", at: [3, 3 + low - lowest], rotation: 90 });
    };
    const sides = (doc: Document): string[] => roofed_(doc).filter((w) => !w.endsWith("sitUp"));
    expect(sides(bed(L150 + 0.05))).toEqual([]);
    expect(sides(bed(L150 - 0.05)).length).toBe(1);
    expect(roofed_(facing(shed(), "s", "sofa", L150 + 0.05))).toEqual(["s/s0 front"]);
  });
});

describe("at levels (AC-04)", () => {
  it("on a 0.45 m platform the zone needs 2.45 m", () => {
    const L245 = lineAt(2.45);
    const deck = withDeck(shed(), { id: "p", at: [3, 3.2], w: 4, d: 4, top: 0.45, solid: true });
    expect(roofed_(wardrobe(deck, L200 + 0.1, "p"))).toEqual(["w/s0 front"]);
    expect(roofed_(wardrobe(deck, L245 + 0.001, "p"))).toEqual([]);
  });

  it("on a loft nothing is checked; on a platform under the same flat ceiling it is", () => {
    const flat = withCeiling(rectDoc(0.1, 0.1, 5.9, 5.9), 2.6);
    const loft = withDeck(flat, { id: "l", at: [3, 3], w: 3, d: 3, top: 2.15, solid: false });
    expect(roofed_(wardrobe(loft, 2.5, "l"))).toEqual([]);
    const platform = withDeck(flat, { id: "p", at: [3, 3], w: 3, d: 3, top: 0.7, solid: true });
    expect(roofed_(wardrobe(platform, 2.5, "p"))).toEqual(["w/s0 front"]);
  });
});

describe("flat ceilings (AC-05)", () => {
  it("under a flat 2.50 ceiling nothing is blocked by the roof", () => {
    const flat = withCeiling(rectDoc(0.1, 0.1, 5.9, 5.9), 2.5);
    expect(roofed_(place(wardrobe(flat, 1), { object: "d", kind: "desk", at: [1.5, 4] }))).toEqual([]);
  });

  it("under a flat 1.90 ceiling a Stand zone is blocked and a Sit zone is not", () => {
    const low = withCeiling(rectDoc(0.1, 0.1, 5.9, 5.9), 1.9);
    const doc = place(place(low, { object: "s", kind: "sofa", at: [3, 2] }), { object: "d", kind: "desk", at: [3, 4.5] });
    expect(roofed_(doc)).toEqual(["s/s0 front"]);
  });
});

describe("under a dormer (dormers AC-09)", () => {
  it("a sofa's front zone blocked by the roof is clear once a dormer covers it, and blocked again when it straddles a cheek", () => {
    // x 1.6..4.4, front 2.20, pitch 5°: its plane is above 2.00 everywhere, about 2.04 m deep.
    const dormer = { ...DORMER, at: 3, w: 2.8 };
    expect(roofed_(facing(withDormers(shed(), dormer), "s", "sofa", L150 + 0.01))).toEqual([]);
    expect(roofed_(facing(withDormers(shed(), { ...dormer, at: 4.2 }), "s", "sofa", L150 + 0.01))).toEqual(["s/s0 front"]);
  });
});

describe("what is never blocked by the roof (AC-06)", () => {
  it("a side turned off", () => {
    const doc = place(shed(), { object: "w", kind: "wardrobe", at: [3, L200 - 0.1 + 0.9], sides: { front: false, back: false, left: false, right: false } });
    expect(roofed_(doc)).toEqual([]);
  });

  it("a door's swing and a balcony window's zone", () => {
    const window: RoofWindow = { id: "b/r0", at: { x: 3, y: 1.4 }, w: 0.94, l: 1.18, type: "balcony" };
    const doc = withOpening({ ...shed(), roofWindows: { [window.id]: window } }, { id: "door", wall: "W1", offset: 1 });
    expect(clearanceWarnings(doc, "s0").filter((w) => w.against.table === "ceilings")).toEqual([]);
  });
});

describe("shapes", () => {
  it("an L counter's front zone crossing the line is listed once (AC-07)", () => {
    const doc = place(shed(), { object: "k", kind: "cornerCounter", at: [3, 2.3] });
    expect(roofed_(doc)).toEqual(["k/s0 front"]);
  });

  it("on a hipped end the zone is checked against that end's slope", () => {
    // A 10 × 6 box, the ridge at y 3 from x 3 to 7, a hip at each end.
    const hipped = roofed(rectDoc(0.1, 0.1, 9.9, 5.9), { height: 0.8, shape: "gable", pitch: 35, falls: "-y", overhang: 0.3, ends: "hips" });
    // Its front zone from y 2.40, where the long slope is 0.80 + 2.40 × tan 35 = 2.48 m.
    expect(roofed_(facing(hipped, "s", "sofa", 2.4, null, 5))).toEqual([]);
    expect(roofed_(facing(hipped, "s", "sofa", 2.4, null, 1.5))).toEqual(["s/s0 front"]);
  });
});
