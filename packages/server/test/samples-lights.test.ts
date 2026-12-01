import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lightOf } from "@fm/domain";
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
