import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import { CEILING_ID, emptyDocument, type Document } from "../src/model";
import { highSide, roofOf, type Falls } from "../src/roof";
import { ceilingAtPoint } from "../src/roof";
import { placementRange, wallRange } from "../src/queries/vertical";
import { placementFit } from "../src/queries/fit";
import { validateDocument } from "../src/validate";
import { place, rectDoc, withDeck, run } from "./helpers";
import { roofed, house } from "./roof-kit";

// setCeiling with a roof (roofs.03, .07, .15, .20) and every check under the slope (roofs.02, .09, .17; AC-03, AC-04, AC-06).

/** A 6.00 × 2.55 m outer box; the room inside runs 0.20 to 5.80 and 0.20 to 2.35. */
const shedOn = (doc: Document, height: number, falls: Falls = "-y", pitch = 10): Document => roofed(doc, { height, shape: "shed", pitch, falls, overhang: 0.3 });
const wardrobe = (doc: Document, y: number, h = 2.4): Document =>
  place(doc, { object: "w", kind: "wardrobe", at: [3, y], state: "s0", size: { w: { standard: 1 }, d: { standard: 0.6 }, h: { standard: h } } });

describe("setCeiling with a roof", () => {
  it("an explicit Flat on a never-shaped ceiling stores no slope, so a first Shed falls across the short span (knownbugs AC-05)", () => {
    const tall = rectDoc(0.1, 0.1, 2.45, 5.9); // a 2.55 × 6.00 m outer box: the short span is along x
    const flat = execute(tall, { type: "setCeiling", shape: "flat" });
    if (!flat.ok) throw new Error(flat.error.message);
    expect(flat.value.doc.ceilings).toEqual(tall.ceilings);
    expect(flat.value.patch.puts).toEqual([]);
    const shed = run(flat.value.doc, { type: "setCeiling", shape: "shed" });
    expect(roofOf(shed)).toEqual(roofOf(run(tall, { type: "setCeiling", shape: "shed" })));
    expect(roofOf(shed).falls).toBe("-x");
    expect(highSide(shed)).toBe(2.95);
  });

  it("a Flat on a roof that was shaped keeps its slope fields (roofs.20)", () => {
    const shed = run(house(), { type: "setCeiling", shape: "shed", height: 2.75, pitch: 10, falls: "-x" });
    const back = run(run(shed, { type: "setCeiling", shape: "flat" }), { type: "setCeiling", shape: "shed" });
    expect(roofOf(back)).toMatchObject({ shape: "shed", pitch: 10, falls: "-x" });
  });

  it("takes the whole set, and a later height alone keeps the shape and the high side", () => {
    const shed = run(house(), { type: "setCeiling", shape: "shed", height: 2.75, pitch: 10 });
    expect(roofOf(shed)).toMatchObject({ shape: "shed", height: 2.75, pitch: 10 });
    const higher = run(shed, { type: "setCeiling", height: 2.85 });
    expect(roofOf(higher)).toMatchObject({ shape: "shed", height: 2.85 });
    expect(roofOf(higher).pitch).toBeCloseTo(7.8, 1); // atan(0.35 / 2.55)
    expect(highSide(higher)).toBe(3.2);
  });

  it("solves the pitch from a high side, and refuses a pitch and a high side together", () => {
    const shed = run(house(), { type: "setCeiling", shape: "shed", height: 2.75, pitch: 10 });
    expect(highSide(run(shed, { type: "setCeiling", highSide: 3.4 }))).toBe(3.4);
    const both = execute(shed, { type: "setCeiling", pitch: 12, highSide: 3.4 });
    expect(both.ok ? null : both.error.kind).toBe("invalidInput");
    const flat = execute(house(), { type: "setCeiling", highSide: 3.4 });
    expect(flat.ok ? null : flat.error.kind).toBe("invalidInput");
  });

  it("starts the direction from the box on a first Shed or Gable, and keeps it across shapes (roofs.15)", () => {
    expect(roofOf(run(house(), { type: "setCeiling", shape: "shed" })).falls).toBe("-y");
    expect(roofOf(run(rectDoc(0.1, 0.1, 2.45, 5.9), { type: "setCeiling", shape: "gable" })).falls).toBe("-x");
    const right = run(run(house(), { type: "setCeiling", shape: "shed", falls: "+x" }), { type: "setCeiling", shape: "gable" });
    expect(roofOf(run(right, { type: "setCeiling", shape: "shed" })).falls).toBe("+x");
  });

  it("refuses a direction or a shape that isn't one", () => {
    expect(execute(house(), { type: "setCeiling", shape: "hip" as "shed" }).ok).toBe(false);
    expect(execute(house(), { type: "setCeiling", shape: "shed", falls: "north" as "-y" }).ok).toBe(false);
  });
});

describe("the eave keeps the ridge (attic.07, .23; AC-03)", () => {
  /** A 6.00 × 4.00 m outer box: a gable's ridge along x, over a run of 2.00 m. */
  const box64 = (): Document => rectDoc(0.1, 0.1, 5.9, 3.9);
  /** The gable at eaves 2.30 and ridge 3.70: about 35°. */
  const gable = (): Document => run(box64(), { type: "setCeiling", shape: "gable", height: 2.3, highSide: 3.7 });
  /** The refusal's words, checking that the drawing `make` builds is left as it was. */
  const refused = (make: () => Document, cmd: Command): string => {
    const doc = make();
    const r = execute(doc, cmd);
    expect(r.ok).toBe(false);
    expect(doc).toEqual(make());
    return r.ok ? "" : r.error.message;
  };

  it("the eave alone keeps the ridge and solves the pitch (AC-03)", () => {
    const g = gable();
    expect(roofOf(g).pitch).toBeCloseTo(35.0, 1);
    expect(highSide(g)).toBe(3.7);
    const low = run(g, { type: "setCeiling", height: 0.3 });
    expect(roofOf(low)).toMatchObject({ shape: "gable", height: 0.3 });
    expect(roofOf(low).pitch).toBeCloseTo(59.53, 2); // atan(3.4 / 2)
    expect(highSide(low)).toBe(3.7);
  });

  it("a field sent as undefined is not given: the eave is still alone (AC-03)", () => {
    const low = run(gable(), { type: "setCeiling", height: 0.3, pitch: undefined, shape: undefined });
    expect(roofOf(low).pitch).toBeCloseTo(59.53, 2);
    expect(highSide(low)).toBe(3.7);
  });

  it("refuses an eave whose pitch would pass 60° or that reaches the ridge (AC-03)", () => {
    expect(refused(gable, { type: "setCeiling", height: 0.2 })).toBe("The pitch would be 60.3°; it must be between 1° and 60°"); // atan 1.75
    expect(refused(gable, { type: "setCeiling", height: 3.7 })).toBe("The eaves would reach the ridge at 3.70 m");
    expect(refused(gable, { type: "setCeiling", height: 3.9 })).toBe("The eaves would reach the ridge at 3.70 m");
    expect(refused(gable, { type: "setCeiling", height: 3.69 })).toBe("The pitch would be 0.3°; it must be between 1° and 60°");
    // Just past a bound, the pitch never reads as the bound itself: 60.006° is not "60.0°", 0.974° is not "1.0°".
    expect(refused(gable, { type: "setCeiling", height: 0.235 })).toBe("The pitch would be 60.01°; it must be between 1° and 60°");
    expect(refused(gable, { type: "setCeiling", height: 3.666 })).toBe("The pitch would be 0.97°; it must be between 1° and 60°");
    const shed = (): Document => run(box64(), { type: "setCeiling", shape: "shed", height: 2.3, highSide: 3.7 });
    expect(refused(shed, { type: "setCeiling", height: 3.7 })).toBe("The low wall would reach the high wall at 3.70 m");
  });

  it("moving a long wall keeps the eave and the pitch and moves the ridge (AC-03)", () => {
    const low = run(gable(), { type: "setCeiling", height: 0.3 });
    const out = run(low, { type: "moveJoints", moves: [{ jointId: "J3", to: { x: 5.9, y: 4.9 } }, { jointId: "J4", to: { x: 0.1, y: 4.9 } }] }); // a 6 × 5 box: run 2.50
    expect(roofOf(out).height).toBe(0.3);
    expect(roofOf(out).pitch).toBeCloseTo(59.53, 2);
    expect(highSide(out)).toBe(4.55);
  });

  it("a height with a high side solves between them, with a pitch sets both, with anything else keeps the pitch (AC-03)", () => {
    const g = gable();
    const between = run(g, { type: "setCeiling", height: 0.5, highSide: 3 });
    expect(roofOf(between).pitch).toBeCloseTo(51.34, 2);
    expect(highSide(between)).toBe(3);
    const both = run(g, { type: "setCeiling", height: 0.5, pitch: 45 });
    expect(roofOf(both).pitch).toBe(45);
    expect(highSide(both)).toBe(2.5);
    const pitch = roofOf(g).pitch;
    for (const cmd of [{ height: 1, overhang: 0.2 }, { height: 1, falls: "-x" as const }, { shape: "shed" as const, height: 1 }]) {
      const after = roofOf(run(g, { type: "setCeiling", ...cmd }));
      expect(after.height).toBe(1);
      expect(after.pitch).toBe(pitch);
    }
  });

  it("with no walls a height keeps the pitch and a typed ridge is refused (AC-03)", () => {
    const none = (): Document => run(run(emptyDocument(), { type: "setCeiling", shape: "gable", height: 2.3, pitch: 35 }), { type: "setCeiling", height: 0.3 });
    expect(roofOf(none())).toMatchObject({ height: 0.3, pitch: 35 });
    expect(refused(none, { type: "setCeiling", highSide: 3.7 })).toBe("Draw the walls first: the ridge is measured over them");
    expect(refused(house, { type: "setCeiling", highSide: 3.4 })).toBe("A flat ceiling has no high side");
  });

  it("the same eave again changes nothing", () => {
    const g = run(box64(), { type: "setCeiling", shape: "gable", height: 2.3, pitch: 35 }); // re-solved through the 3.70 ridge, 35° would read 34.99°
    const r = execute(g, { type: "setCeiling", height: 2.3 });
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.patch.puts).toEqual([]);
    expect(roofOf(r.value.doc)).toEqual(roofOf(g));
    const near = execute(g, { type: "setCeiling", height: 2.3004 }); // the same eave to the millimetre
    if (!near.ok) throw new Error(near.error.message);
    expect(near.value.patch.puts).toEqual([]);
    expect(roofOf(near.value.doc)).toEqual(roofOf(g));
  });
});

describe("switching shapes (roofs.07, AC-06)", () => {
  it("Flat to Shed keeps the height as the low side and is never refused", () => {
    const furnished = wardrobe(roofed(house(), { height: 2.5 }), 0.8, 2.45);
    const shed = run(furnished, { type: "setCeiling", shape: "shed" });
    expect(roofOf(shed).height).toBe(2.5);
  });

  it("back to Flat is refused when something stands above the low side, and nothing changes", () => {
    const doc = wardrobe(shedOn(house(), 2.3), 2.35);
    const r = execute(doc, { type: "setCeiling", shape: "flat" });
    expect(r.ok).toBe(false);
  });
});

describe("pieces under the slope (AC-04)", () => {
  it("a 2.40 m wardrobe against the low wall is refused with the ceiling there, and accepted by the high wall", () => {
    const doc = shedOn(house(), 2.3);
    const low = execute(doc, { type: "placeObject", opId: "o1", state: "s0", object: { kind: "wardrobe", size: { w: 1, d: 0.6, h: 2.4 } }, at: { x: 3, y: 0.8 }, deck: null });
    expect(low.ok).toBe(false);
    expect(low.ok ? "" : low.error.message).toContain("2.34");
    const high = execute(doc, { type: "placeObject", opId: "o1", state: "s0", object: { kind: "wardrobe", size: { w: 1, d: 0.6, h: 2.4 } }, at: { x: 3, y: 2.35 }, deck: null });
    expect(high.ok).toBe(true);
  });
});

describe("wall edits move the roof (AC-03)", () => {
  it("moving the high wall 0.50 m out keeps the low side and the pitch, and raises the high side", () => {
    const doc = shedOn(house(), 2.75);
    const out = run(doc, { type: "moveJoints", moves: [{ jointId: "J3", to: { x: 5.9, y: 2.95 } }, { jointId: "J4", to: { x: 0.1, y: 2.95 } }] });
    expect(roofOf(out)).toMatchObject({ height: 2.75, pitch: 10 });
    expect(highSide(out)).toBe(3.288);
    for (const p of [{ x: 1, y: 0.3 }, { x: 3, y: 1.2 }, { x: 5, y: 2.5 }]) expect(ceilingAtPoint(out, p)).toBeGreaterThanOrEqual(ceilingAtPoint(doc, p));
  });

  it("moving the low wall in, under a piece that then no longer fits, is refused and nothing changes", () => {
    const doc = wardrobe(shedOn(house(), 2.3, "+y"), 1.2);
    const r = execute(doc, { type: "moveJoints", moves: [{ jointId: "J3", to: { x: 5.9, y: 1.55 } }, { jointId: "J4", to: { x: 0.1, y: 1.55 } }] });
    expect(r.ok).toBe(false);
  });
});

describe("walls under the slope (roofs.09, .17)", () => {
  it("a full wall's range tops at its highest point", () => {
    const doc = shedOn(house(), 2.75);
    expect(wallRange(doc, "W2")?.top).toBe(3.2); // the right wall, along y: from the low side up to the high one
    expect(wallRange(doc, "W1")?.top).toBe(2.785); // the low wall: the slope over its 0.20 m, at its inner face
  });

  it("a fixed-top wall must stay under the lowest ceiling along it", () => {
    const doc = shedOn(house(), 2.3);
    expect(execute(doc, { type: "setWallTop", wallId: "W1", top: 2.4 }).ok).toBe(false);
    expect(execute(doc, { type: "setWallTop", wallId: "W3", top: 2.4 }).ok).toBe(true);
  });

  it("a full wall is never refused for rising to the ceiling", () => {
    expect(execute(house(), { type: "setCeiling", shape: "gable", height: 2.3, pitch: 35 }).ok).toBe(true);
  });

  it("a loft whose slab meets the slope is refused, one under it accepted", () => {
    const doc = shedOn(house(), 2.3);
    expect(validateDocument(withDeck(doc, { id: "L", at: [3, 0.9], w: 2, d: 1.2, top: 2.4, solid: false })).ok).toBe(false);
    expect(validateDocument(withDeck(doc, { id: "L", at: [3, 1.9], w: 2, d: 0.8, top: 2.15, solid: false })).ok).toBe(true);
  });
});

describe("a hung piece by a low eave (attic AC-09)", () => {
  // A 6.00 × 4.00 m outer box (0–6 × 0–4) under an eave-0 gable at 45°: the ridge along x at y 2.00, the ceiling over a
  // point its distance from the nearer eave's outer face.
  const attic = (): Document => roofed(rectDoc(0.1, 0.1, 5.9, 3.9), { height: 0, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 });
  // A placement's `at` is the middle of its footprint's back edge: a 0.30 m deep pendant centred at y has it at y + 0.15.
  const at = (y: number): { x: number; y: number } => ({ x: 3, y: Math.round((y + 0.15) * 1000) / 1000 });
  const pendant = (y: number, deck: string | null = null): Command => ({ type: "placeObject", opId: "gp", state: "s0", object: { kind: "globePendant" }, at: at(y), deck });
  const fitAt = (doc: Document, y: number, surface: string | null = null) =>
    placementFit(doc, { kind: "globePendant", state: "s0", at: at(y), rotation: 0, config: "standard", surface });
  const mm = (r: { bottom: number; top: number } | null): { bottom: number; top: number } | null => r && { bottom: Math.round(r.bottom * 1000) / 1000, top: Math.round(r.top * 1000) / 1000 };
  const pendantId = (doc: Document): string => Object.values(doc.placements).find((p) => doc.objects[p.object]?.kind === "globePendant")?.id ?? "";

  it("a Globe pendant centred 0.60 m in from the eave is refused: it would hang below the floor", () => {
    const r = execute(attic(), pendant(0.6)); // the ceiling over its ring is 0.45 to 0.75: its bottom 0.45 − 0.80 = −0.35
    expect(r.ok ? "accepted" : r.error.message).toBe("Globe pendant would hang below the floor here");
    expect(fitAt(attic(), 0.6)).toEqual({ fits: false, reason: "belowFloor" });
  });

  it("centred 1.50 m in it is accepted, hanging 0.55–1.35", () => {
    const doc = run(attic(), pendant(1.5));
    expect(mm(placementRange(doc, pendantId(doc)))).toEqual({ bottom: 0.55, top: 1.35 });
    expect(fitAt(attic(), 1.5)).toEqual({ fits: true, reason: null });
  });

  it("placementFit and execute agree across the slope", () => {
    const seen = new Set<boolean>();
    for (let i = 0; i <= 34; i++) {
      const y = Math.round((0.3 + i * 0.05) * 100) / 100;
      const fits = fitAt(attic(), y).fits;
      expect(fits, `y ${y}`).toBe(execute(attic(), pendant(y)).ok);
      seen.add(fits);
    }
    expect([...seen].sort()).toEqual([false, true]);
  });

  it("on a loft, a pendant whose bottom passes the loft's top is refused as overlapping the deck, as today", () => {
    const doc = withDeck(attic(), { id: "L", at: [3, 2], w: 2, d: 1.2, top: 1.3, solid: false });
    expect(validateDocument(doc).ok).toBe(true); // the ceiling over the slab is at least 1.40
    const r = execute(doc, pendant(1.6, "L")); // the ring is y 1.45–1.75: it hangs 0.65–1.45, under the slab's top at 1.30
    expect(r.ok).toBe(false);
    const message = r.ok ? "" : r.error.message;
    expect(message).toContain("overlap");
    expect(message).not.toContain("below the floor");
    expect(fitAt(doc, 1.6, "L").reason).toBe("deck");
  });

  it("a roof edit that would put a placed pendant below the floor is refused, and nothing changes", () => {
    const doc = run(attic(), pendant(1.5));
    // The eave stays at 0: the ceiling over the ring becomes 1.35 · tan 30° = 0.78, the bottom −0.02.
    const r = execute(doc, { type: "setCeiling", pitch: 30 });
    expect(r.ok ? "accepted" : r.error.message).toBe("Globe pendant would hang below the floor here");
    expect(roofOf(doc).pitch).toBe(45);
  });

  it("not only under a slope: a 1.20 m tall pendant under a flat 1.00 m ceiling is refused with the same words", () => {
    const doc: Document = { ...rectDoc(0.1, 0.1, 5.9, 3.9), ceilings: { [CEILING_ID]: { id: CEILING_ID, height: 1 } } };
    // placeObject takes no height for a kind that isn't lowerable (clarity.11): the pendant is placed at its own 0.80 m
    // (0.20–1.00), then made 1.20 m tall.
    const placed = run(doc, pendant(2));
    const r = execute(placed, { type: "setObjectSize", objectId: "gp/o0", w: 0.3, d: { standard: 0.3 }, h: { standard: 1.2 } });
    expect(r.ok ? "accepted" : r.error.message).toBe("Globe pendant would hang below the floor here");
  });
});
