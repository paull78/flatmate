import { emptyStored, unwrap } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import { CEILING_ID, type Document } from "../src/model";
import { applyPatch, invertPatch } from "../src/patch";
import { deserialize, serialize } from "../src/serialize";
import { parseTables } from "../src/shape-tables";
import { rectDoc } from "./helpers";

// The roofWindows table (roofwin.03, .20): a drawing stored before the cycle loads with the table
// empty through both load paths; a row round-trips; the generic delete removes one and its inverse brings it back.

const ROW = { id: "sky/r0", at: { x: 2, y: 1.5 }, w: 0.78, l: 1.18 };
/** A copy of a record without one key, as a file written before that table existed. */
const without = (o: Record<string, unknown>, key: string): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
const SHED = { id: CEILING_ID, height: 2.4, shape: "shed" as const, pitch: 10, falls: "-y" as const, overhang: 0.3 };
const withWindow = (): Document => ({ ...rectDoc(0, 0, 6, 4), ceilings: { [CEILING_ID]: SHED }, roofWindows: { [ROW.id]: ROW } }); // under a sloped roof (I27)

describe("the roofWindows table", () => {
  it("a stored drawing without roofWindows loads with the table empty", () => {
    expect(unwrap(parseTables(without(emptyStored(), "roofWindows"))).roofWindows).toEqual({});
    const file = without(serialize(rectDoc(0, 0, 6, 4)), "roofWindows");
    expect(unwrap(deserialize(JSON.parse(JSON.stringify(file)))).roofWindows).toEqual({});
  });

  it("a row round-trips through serialize", () => {
    const doc = withWindow();
    expect(unwrap(deserialize(JSON.parse(JSON.stringify(serialize(doc))))).roofWindows).toEqual({ [ROW.id]: ROW });
  });

  it("a row with an extra key or a bad size is a shape error", () => {
    const bad = (row: unknown) => deserialize(JSON.parse(JSON.stringify({ ...serialize(rectDoc(0, 0, 6, 4)), roofWindows: { [ROW.id]: row } })));
    expect(bad({ ...ROW, kind: "fixed" }).ok).toBe(false);
    expect(bad({ ...ROW, w: "wide" }).ok).toBe(false);
  });

  it("a row with falls round-trips; a bad falls is a shape error", () => {
    const load = (row: unknown) => deserialize(JSON.parse(JSON.stringify({ ...serialize(withWindow()), roofWindows: { [ROW.id]: row } })));
    // Under a shed falling −x, so the stored slope is the roof's and the file passes I28 on load.
    const stored = { ...ROW, falls: "-x" };
    const doc: Document = { ...withWindow(), ceilings: { [CEILING_ID]: { ...SHED, falls: "-x" } }, roofWindows: { [ROW.id]: { ...ROW, falls: "-x" } } };
    expect(unwrap(deserialize(JSON.parse(JSON.stringify(serialize(doc))))).roofWindows).toEqual({ [ROW.id]: stored });
    expect(load({ ...ROW, falls: "down" }).ok).toBe(false);
    expect(load({ ...ROW, falls: "-x", kind: "fixed" }).ok).toBe(false);
    expect(unwrap(load(ROW)).roofWindows).toEqual({ [ROW.id]: ROW });
  });

  it("delete removes a roof window and its inverse restores it", () => {
    const doc = withWindow();
    const r = unwrap(execute(doc, { type: "deleteEntities", ids: [{ table: "roofWindows", id: ROW.id }] }));
    expect(r.doc.roofWindows).toEqual({});
    expect(unwrap(applyPatch(r.doc, invertPatch(r.patch))).roofWindows).toEqual({ [ROW.id]: ROW });
  });
});
