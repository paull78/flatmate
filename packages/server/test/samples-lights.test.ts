import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ROOF_THICKNESS, ceilingOver, chimneyTop, kindOf, lightOf, placementCentre, placementRange } from "@fm/domain";
import type { Document } from "@fm/domain";
import { SAMPLES } from "../scripts/samples";
import { seeded } from "./seeded";

// The sample houses show the lights and roof windows (samplelights.02; samplelights steps 01–05, AC-01): at least one
// light in every house, at least one roof window in each house under a shed or gable, none under the Tokyo loft's flat
// ceiling.

const FLAT = new Set(["Tokyo loft"]);

let dir = "";
beforeEach(async () => { dir = await mkdtemp(join(tmpdir(), "fm-samples-lights-")); });
afterEach(async () => { await rm(dir, { recursive: true, force: true }); });

/** The kinds of the lights placed in any layout. */
const lights = (doc: Document): string[] => Object.values(doc.objects).flatMap((o) => (lightOf(o.kind) === null ? [] : [o.kind]));

for (const sample of SAMPLES) {
  describe(sample.name, () => {
    it("has at least one light", async () => {
      expect(lights(await seeded(sample, dir)).length).toBeGreaterThan(0);
    });
    it(FLAT.has(sample.name) ? "has no roof window, under its flat ceiling" : "has at least one roof window", async () => {
      const count = Object.keys((await seeded(sample, dir)).roofWindows).length;
      if (FLAT.has(sample.name)) expect(count).toBe(0);
      else expect(count).toBeGreaterThan(0);
    });
  });
}

describe("Notched cottage's table pendant (beamlights.04; AC-06)", () => {
  /** The one placement of the object `opId/o0` (the seed's op ID). */
  const placementOf = (doc: Document, opId: string): string => Object.values(doc.placements).find((p) => p.object === `${opId}/o0`)?.id ?? "";

  it("hangs from the middle collar tie, centred over the dining table, about a metre over its top", async () => {
    const sample = SAMPLES.find((s) => s.name === "Notched cottage");
    if (!sample) throw new Error("no cottage");
    const doc = await seeded(sample, dir);
    const [lamp, table, tie] = ["lamp-table", "table", "tie-2"].map((op) => placementOf(doc, op));
    const lampPlacement = doc.placements[lamp ?? ""];
    const tablePlacement = doc.placements[table ?? ""];
    const centre = lampPlacement ? placementCentre(doc, lampPlacement) : null;
    const tableCentre = tablePlacement ? placementCentre(doc, tablePlacement) : null;
    expect(centre?.x).toBeCloseTo(tableCentre?.x ?? NaN, 3);
    expect(centre?.y).toBeCloseTo(tableCentre?.y ?? NaN, 3);
    const lampRange = placementRange(doc, lamp ?? "");
    const tieRange = placementRange(doc, tie ?? "");
    const tableRange = placementRange(doc, table ?? "");
    expect(lampRange?.top).toBeCloseTo(tieRange?.bottom ?? NaN, 6);
    const over = (lampRange?.bottom ?? NaN) - (tableRange?.top ?? NaN);
    expect(over).toBeGreaterThanOrEqual(0.95);
    expect(over).toBeLessThanOrEqual(1.05);
  });
});

describe("Notched cottage's stove flue (chimney.06; AC-06)", () => {
  it("its stove's pipe ends 0.90 m above the roof over its centre when the roof is drawn", async () => {
    const sample = SAMPLES.find((s) => s.name === "Notched cottage");
    if (!sample) throw new Error("no cottage");
    const doc = await seeded(sample, dir);
    const stove = Object.values(doc.placements).find((p) => doc.objects[p.object]?.kind === "woodStove");
    const centre = stove ? placementCentre(doc, stove) : null;
    if (!stove || !centre) throw new Error("no stove");
    expect(kindOf("woodStove")?.flue).toBe("pipe");
    const roofTop = ceilingOver(doc, [centre]) + ROOF_THICKNESS;
    expect(chimneyTop(doc, centre)).toBeCloseTo(roofTop + 0.9, 9);
    expect(chimneyTop(doc, centre)).toBeGreaterThan((placementRange(doc, stove.id)?.top ?? 0) + 2);
  });
});

