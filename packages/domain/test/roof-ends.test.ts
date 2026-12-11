import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import { CEILING_ID, type Document } from "../src/model";
import { ceilingAtPoint, endsSides, highSide, ridgeEnds, roofOf, roofPresetOf, type Falls } from "../src/roof";
import { roofAfter } from "../src/commands/heights";
import { rectDoc, refusal } from "./helpers";
import { run } from "./cabin";
import { roofed } from "./roof-kit";

// A gable's ends on the ceiling row (attic.17, .22, .24): kept through every setCeiling that doesn't name them, and
// read by the ridge rule and the eave rule through the roof's true top; set by the command's own `ends` (attic.24, .31).

/** A 6 × 4 m outer box of 0.20 m walls: x 0–6, y 0–4. */
const box64 = (): Document => rectDoc(0.1, 0.1, 5.9, 3.9);
const ceiling = (fields: Omit<Extract<Command, { type: "setCeiling" }>, "type">): Command => ({ type: "setCeiling", ...fields });
const endsOf = (doc: Document): string | undefined => doc.ceilings[CEILING_ID]?.ends;

describe("the stored ends (attic.24)", () => {
  it("a setCeiling that names no ends keeps them", () => {
    const doc = roofed(box64(), { height: 0.5, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3, ends: "hipStart" });
    expect(endsOf(run(doc, ceiling({ pitch: 40 })))).toBe("hipStart");
    const shed = run(doc, ceiling({ shape: "shed" }));
    expect(endsOf(shed)).toBe("hipStart");
    expect(roofOf(run(shed, ceiling({ shape: "gable" }))).ends).toBe("hipStart");
    expect(endsOf(run(doc, ceiling({ shape: "flat", height: 2.4 })))).toBe("hipStart");
    const same = execute(doc, ceiling({ height: 0.5, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 }));
    if (!same.ok) throw new Error(same.error.message);
    expect(same.value.patch.puts).toEqual([]);
    expect(same.value.doc).toBe(doc);
  });
});

describe("the ridge rule and the eave rule with hips (attic.22, .23)", () => {
  /** AC-12's roof: the hips meet before the ridge, the top 2.00. */
  const ac12 = (ends: "hips" | "gables"): Document => roofed(box64(), { height: 0, shape: "gable", pitch: 45, falls: "-x", overhang: 0.3, ends });

  it("MIN_RIDGE measures the hipped roof's top", () => {
    expect(highSide(ac12("hips"))).toBe(2);
    expect(refusal(ac12("hips"), ceiling({ pitch: 25 }))).toBe("The roof's ridge would be 0.93 m; it must be at least 1.00 m");
    expect(highSide(run(ac12("gables"), ceiling({ pitch: 25 })))).toBe(1.399); // 3 × tan 25°, shown 1.40
  });

  it("the eave keeps a hipped roof's top", () => {
    const doc = run(ac12("hips"), ceiling({ height: 0.5 }));
    expect(highSide(doc)).toBe(2);
    expect(roofOf(doc).pitch).toBeCloseTo((Math.atan(1.5 / 2) * 180) / Math.PI, 6); // 36.87°, over the effective run 2.00
  });

  it("the run doesn't depend on the eave: a negative eave with a ridge meets I17's eaves bound", () => {
    const doc = roofed(box64(), { height: 2, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 });
    expect(refusal(doc, ceiling({ height: -5, highSide: 3 }))).toContain("The eaves must be between 0.00 and 10 m");
  });
});

/** An eave-0 gable at 45° with no ends stored, falling toward `falls` and its opposite. */
const gableOn = (doc: Document, falls: Falls = "-y"): Document => roofed(doc, { height: 0, shape: "gable", pitch: 45, falls, overhang: 0.3 });
/** An outer box 0..6 × 0..4. */
const box6x4 = (): Document => rectDoc(0.1, 0.1, 5.9, 3.9);
const labelOf = (doc: Document): string => endsSides(roofOf(doc).ends, roofOf(doc).falls);

describe("the ends' words (attic.24)", () => {
  it("endsSides names the hipped side along the ridge", () => {
    expect(endsSides("gables", "-y")).toBe("Gables");
    expect(endsSides("hips", "-x")).toBe("Hips");
    expect(endsSides("hipStart", "-y")).toBe("Hip on the left");
    expect(endsSides("hipEnd", "+y")).toBe("Hip on the right");
    expect(endsSides("hipStart", "-x")).toBe("Hip on the bottom");
    expect(endsSides("hipEnd", "+x")).toBe("Hip on the top");
    expect(ridgeEnds("-y")).toEqual(["-x", "+x"]);
    expect(ridgeEnds("+x")).toEqual(["-y", "+y"]);
  });
});

describe("setCeiling's ends (attic.17, .24, .31)", () => {
  const hipStart = (): Document => run(gableOn(box6x4()), ceiling({ ends: "hipStart" }));

  it("setCeiling sets a hip on the left: (0.50, 2.00) reads 0.50, the ridge 2.00 (AC-04)", () => {
    const doc = gableOn(box6x4());
    expect(ceilingAtPoint(doc, { x: 0.5, y: 2 })).toBe(2);
    const r = execute(doc, ceiling({ ends: "hipStart" }));
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.patch.puts).not.toEqual([]); // only the ends change: the row's comparison sees them (attic.48)
    expect(roofOf(r.value.doc).ends).toBe("hipStart");
    expect(ceilingAtPoint(r.value.doc, { x: 0.5, y: 2 })).toBe(0.5);
    expect(highSide(r.value.doc)).toBe(2);
  });

  it("the ends stay through Shed and Flat and back (AC-13)", () => {
    const shed = run(hipStart(), ceiling({ shape: "shed" }));
    expect(roofOf(shed).ends).toBe("hipStart");
    expect(ceilingAtPoint(shed, { x: 0.5, y: 2 })).toBe(2); // a shed reads no hip
    expect(labelOf(run(shed, ceiling({ shape: "gable" })))).toBe("Hip on the left");
    const flat = run(hipStart(), ceiling({ shape: "flat", height: 2.4 }));
    expect(roofOf(run(flat, ceiling({ shape: "gable" }))).ends).toBe("hipStart");
  });

  it("flipping Ridge along keeps the hip at its start or end (AC-13)", () => {
    const flipped = run(hipStart(), ceiling({ falls: "-x" }));
    expect(roofOf(flipped).ends).toBe("hipStart");
    expect(labelOf(flipped)).toBe("Hip on the bottom");
    expect(labelOf(run(flipped, ceiling({ falls: "-y" })))).toBe("Hip on the left");
    expect(labelOf(run(gableOn(box6x4()), ceiling({ ends: "hipEnd" }), ceiling({ falls: "-x" })))).toBe("Hip on the top");
    expect(roofOf(run(gableOn(box6x4()), ceiling({ ends: "hips" }), ceiling({ falls: "-x" }))).ends).toBe("hips");
  });

  it("Hips on a box 1.50 m along its ridge are refused naming 1.00 m; a hip on the left passes (AC-02)", () => {
    const doc = gableOn(rectDoc(0.1, 0.1, 1.4, 5.9)); // 0..1.5 × 0..6, the ridge along x at 3.00
    expect(highSide(doc)).toBe(3);
    const r = execute(doc, ceiling({ ends: "hips" }));
    expect(r.ok ? "accepted" : r.error.message).toBe("The roof's ridge would be 0.75 m; it must be at least 1.00 m");
    expect(roofOf(doc).ends).toBe("gables");
    expect(highSide(run(doc, ceiling({ ends: "hipStart" })))).toBe(1.5);
  });

  it("Hips on AC-12's box pass at 2.00", () => {
    const doc = run(gableOn(box6x4(), "-x"), ceiling({ ends: "hips" })); // the ridge along y, 4 m long, at 3.00 with gables
    expect(highSide(doc)).toBe(2);
  });

  it("a ridge given with new ends is solved for the hipped roof (AC-12's box)", () => {
    const doc = run(gableOn(box6x4(), "-x"), ceiling({ ends: "hips", highSide: 3 }));
    expect(roofOf(doc).pitch).toBeCloseTo(56.31, 2); // atan(3 / 2), not 45
    expect(highSide(doc)).toBeCloseTo(3, 3);
    expect(roofOf(doc).ends).toBe("hips");
  });

  it("an ends that isn't one is refused", () => {
    const r = execute(gableOn(box6x4()), ceiling({ ends: "hip" as "hips" }));
    expect(r.ok ? "accepted" : [r.error.kind, r.error.message]).toEqual(["invalidInput", "Invalid roof ends"]);
  });

  it("setting the stored ends again changes nothing", () => {
    const doc = hipStart();
    const r = execute(doc, ceiling({ ends: "hipStart" }));
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.doc).toBe(doc);
  });

  it("a preset's values with gables match it, any hip reads Custom (AC-13)", () => {
    const small = { shape: "gable", height: 2.5, pitch: 25, falls: "-y", overhang: 0.3 } as const;
    expect(roofPresetOf({ ...small, ends: "gables" })?.id).toBe("smallGable");
    expect(roofPresetOf({ ...small, ends: "hipStart" })).toBeNull();
    expect(roofPresetOf({ shape: "gable", height: 0, pitch: 60, falls: "-y", overhang: 0.3, ends: "gables" })?.id).toBe("aFrame");
  });

  it("a shed keeping a gable's hidden hip still reads its preset: only a gable's ends count", () => {
    const hipped = run(box6x4(), ceiling({ shape: "gable", height: 0, pitch: 45, falls: "-y" }));
    const shed = run(run(hipped, ceiling({ ends: "hipStart" })), ceiling({ shape: "shed", height: 2.75, pitch: 10 }));
    expect(endsOf(shed)).toBe("hipStart");
    expect(roofPresetOf(roofOf(shed))?.id).toBe("tinyShed");
  });

  it("roofAfter gives the roof an edit leaves", () => {
    expect(roofAfter(rectDoc(0.1, 0.1, 2.45, 5.9), { type: "setCeiling", shape: "gable" })?.falls).toBe("-x"); // a first slope takes its direction from the box
    expect(roofAfter(gableOn(box6x4()), { type: "setCeiling", shape: "shed" })?.shape).toBe("shed");
    expect(roofAfter(gableOn(box6x4()), { type: "setCeiling", pitch: 12, highSide: 3 })).toBeNull();
  });
});
