import type { Point } from "@fm/protocol";
import { unwrap } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import type { Command } from "../src/commands/types";
import type { Document, RoofWindow } from "../src/model";
import { BALCONY_ROOF_WINDOW_PRESETS, DEFAULT_BALCONY_ROOF_WINDOW, ROOF_WINDOW_PRESETS, roofWindowPresets, roofWindowType, roofWindowView, type RoofWindowType } from "../src/queries/roof-windows";
import { deserialize, serialize } from "../src/serialize";
import { refusal } from "./helpers";
import { gable, shed } from "./roof-kit";

// A roof window's type (balconywin.04, .05, .10): Plain is no key at all, Balcony is `type: "balcony"`; the type changes
// no size, fit or refusal, and every edit keeps it.

const at = (x: number, y: number): Point => ({ x, y });
type Extra = { w?: number; l?: number; windowType?: RoofWindowType; opId?: string };
const add = (p: Point, extra: Extra = {}): Command => ({ type: "addRoofWindow", opId: "sky", at: p, w: 0.94, l: 2.52, ...extra });
const ID = "sky/r0";
const roundTrip = (doc: Document): Document => unwrap(deserialize(JSON.parse(JSON.stringify(serialize(doc)))));
const run = (doc: Document, cmd: Command): Document => unwrap(execute(doc, cmd)).doc;
/** A gable 6.00 × 2.55 at 45°: each slope is 1.275 deep on the plan, so 2.52 × cos 45 = 1.78 doesn't fit; a shed's does. */
const balconyDoc = (): Document => run(shed("-y", 30), { type: "addRoofWindow", opId: "sky", at: at(3, 1.275), w: 0.94, l: 2.52, windowType: "balcony" });

describe("a roof window's type", () => {
  it("a row without type loads, saves and reads as plain", () => {
    const doc = run(run(shed("-y", 30), add(at(1.5, 1.2), { w: 0.78, l: 1.18 })), { type: "addRoofWindow", opId: "sun", at: at(4.5, 1.2), w: 0.55, l: 0.78 });
    const back = roundTrip(doc);
    expect(back.roofWindows).toEqual(doc.roofWindows);
    expect(JSON.stringify(serialize(back))).toBe(JSON.stringify(serialize(doc)));
    for (const row of Object.values(back.roofWindows)) {
      expect(Object.hasOwn(row, "type")).toBe(false);
      expect(roofWindowType(row)).toBe("plain");
    }
  });

  it("addRoofWindow with windowType balcony stores type balcony and round-trips", () => {
    const doc = balconyDoc();
    expect(doc.roofWindows[ID]?.type).toBe("balcony");
    expect(roundTrip(doc).roofWindows[ID]).toEqual(doc.roofWindows[ID]);
    expect(roofWindowView(doc, ID)?.type).toBe("balcony");
  });

  it("setRoofWindow windowType balcony then plain returns the same row", () => {
    const plain = run(shed("-y", 30), add(at(3, 1.275)));
    const there = run(plain, { type: "setRoofWindow", id: ID, windowType: "balcony" });
    expect(there.roofWindows[ID]?.type).toBe("balcony");
    const back = run(there, { type: "setRoofWindow", id: ID, windowType: "plain" });
    expect(back.roofWindows[ID]).toEqual(plain.roofWindows[ID]);
    expect(Object.hasOwn(back.roofWindows[ID] ?? {}, "type")).toBe(false);
  });

  it("setRoofWindow with only at, only w or only l keeps a balcony window's type", () => {
    const doc = balconyDoc();
    expect(run(doc, { type: "setRoofWindow", id: ID, at: at(3.1, 1.275) }).roofWindows[ID]?.type).toBe("balcony");
    expect(run(doc, { type: "setRoofWindow", id: ID, w: 0.78 }).roofWindows[ID]?.type).toBe("balcony");
    expect(run(doc, { type: "setRoofWindow", id: ID, l: 2.4 }).roofWindows[ID]?.type).toBe("balcony");
  });

  it("an unknown windowType is refused as invalid input", () => {
    // As a command off the wire: JSON, not a typed literal.
    const raw: Command = JSON.parse('{"type":"addRoofWindow","opId":"sky","at":{"x":3,"y":1.275},"w":0.94,"l":2.52,"windowType":"door"}');
    expect(refusal(shed("-y", 30), raw)).toBe("Invalid type");
  });

  it("a row with an unknown type, or type plain, is refused by the shape check", () => {
    const doc = balconyDoc();
    const load = (row: unknown) => deserialize(JSON.parse(JSON.stringify({ ...serialize(doc), roofWindows: { [ID]: row } })));
    const row: RoofWindow | undefined = doc.roofWindows[ID];
    expect(load(row).ok).toBe(true);
    expect(load({ ...row, type: "cabrio" }).ok).toBe(false);
    expect(load({ ...row, type: "plain" }).ok).toBe(false);
    expect(load({ ...row, type: "balcony", kind: "x" }).ok).toBe(false);
  });

  it("the type changes no refusal", () => {
    const doc = gable("-y", 45);
    for (const p of [at(3, 1.275), at(0.2, 0.5), at(3, 0.6)]) {
      for (const size of [{ w: 0.94, l: 2.52 }, { w: 0.78, l: 0.98 }]) {
        expect(refusal(doc, add(p, { ...size, windowType: "balcony" }))).toBe(refusal(doc, add(p, size)));
      }
    }
    const one = run(doc, add(at(2, 0.6), { w: 0.78, l: 0.98 }));
    expect(refusal(one, add(at(2.2, 0.6), { w: 0.78, l: 0.98, windowType: "balcony", opId: "two" }))).toBe("Two roof windows overlap");
  });
});

describe("the balcony presets", () => {
  it("are 0.78, 0.94 and 1.14 by 2.52, Large the default", () => {
    expect(BALCONY_ROOF_WINDOW_PRESETS.map((p) => [p.id, p.label, p.w, p.l])).toEqual([
      ["balconyMedium", "Medium", 0.78, 2.52],
      ["balconyLarge", "Large", 0.94, 2.52],
      ["balconyWide", "Wide", 1.14, 2.52],
    ]);
    expect(DEFAULT_BALCONY_ROOF_WINDOW.id).toBe("balconyLarge");
    expect(roofWindowPresets("balcony")).toBe(BALCONY_ROOF_WINDOW_PRESETS);
    expect(roofWindowPresets("plain")).toBe(ROOF_WINDOW_PRESETS);
  });

  it("preset ids are unique across both types", () => {
    const ids = [...ROOF_WINDOW_PRESETS, ...BALCONY_ROOF_WINDOW_PRESETS].map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
