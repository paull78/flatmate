import { emptyStored, unwrap } from "@fm/protocol";
import { describe, expect, it } from "vitest";
import { execute } from "../src/commands/execute";
import { CEILING_ID, type Document } from "../src/model";
import { applyPatch, invertPatch } from "../src/patch";
import { dormerViews } from "../src/queries/dormers";
import { deserialize, serialize } from "../src/serialize";
import { parseDormer } from "../src/shape-dormers";
import { parseTables } from "../src/shape-tables";
import { attic, DORMER as ROW, roofed } from "./roof-kit";
import { rectDoc } from "./helpers";

// The dormers table (dormers.05, AC-01, AC-15): six keys, a front on the eave given as a coordinate along it, the back
// derived where the dormer's plane meets the slope; a drawing stored before dormers loads with the table empty.

const withDormer = (): Document => ({ ...attic(), dormers: { [ROW.id]: ROW } });
const without = (o: Record<string, unknown>, key: string): Record<string, unknown> => Object.fromEntries(Object.entries(o).filter(([k]) => k !== key));
const tan = (deg: number): number => Math.tan((deg * Math.PI) / 180);

describe("the dormers table", () => {
  it("parseDormer takes exactly the six keys", () => {
    expect(parseDormer(ROW)).toEqual(ROW);
    expect(parseDormer(without(ROW, "pitch"))).toBeNull();
    expect(parseDormer({ ...ROW, depth: 1 })).toBeNull();
    expect(parseDormer({ ...ROW, falls: "down" })).toBeNull();
    expect(parseDormer({ ...ROW, height: Number.NaN })).toBeNull();
    expect(parseDormer({ ...ROW, at: { x: 4, y: 0 } })).toBeNull();
  });

  it("a stored drawing without dormers loads with the table empty (AC-15)", () => {
    expect(unwrap(parseTables(without(emptyStored(), "dormers"))).dormers).toEqual({});
    const file = without(serialize(attic()), "dormers");
    expect(unwrap(deserialize(JSON.parse(JSON.stringify(file)))).dormers).toEqual({});
  });

  it("a row round-trips through serialize (AC-15)", () => {
    expect(unwrap(deserialize(JSON.parse(JSON.stringify(serialize(withDormer()))))).dormers).toEqual({ [ROW.id]: ROW });
  });

  it("delete removes a dormer and its inverse restores it", () => {
    const r = unwrap(execute(withDormer(), { type: "deleteEntities", ids: [{ table: "dormers", id: ROW.id }] }));
    expect(r.doc.dormers).toEqual({});
    expect(unwrap(applyPatch(r.doc, invertPatch(r.patch))).dormers).toEqual({ [ROW.id]: ROW });
  });
});

describe("addDormer and setDormer", () => {
  it("addDormer stores <opId>/m0, rounded to the millimetre, with the default height and pitch", () => {
    const r = unwrap(execute(attic(), { type: "addDormer", opId: "op1", falls: "-y", at: 4.00049, w: 2.0004 }));
    expect(r.doc.dormers["op1/m0"]).toEqual({ id: "op1/m0", falls: "-y", at: 4, w: 2, height: 2.2, pitch: 5 });
  });

  it("the default front is 0.30 above the eaves when that is higher than 2.20", () => {
    const high = roofed(rectDoc(0.1, 0.1, 7.9, 5.9), { height: 2.1, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 });
    expect(unwrap(execute(high, { type: "addDormer", opId: "op1", falls: "+y", at: 4, w: 2 })).doc.dormers["op1/m0"]?.height).toBe(2.4);
  });

  it("addDormer depends on the dormer, the ceiling row and the full walls under its front (dormers.09)", () => {
    const r = unwrap(execute(attic(), { type: "addDormer", opId: "op1", falls: "-y", at: 4, w: 2 }));
    expect(r.patch.dependencies).toEqual([{ table: "ceilings", id: "ceiling" }, { table: "dormers", id: "op1/m0" }, { table: "walls", id: "W1" }]);
  });

  it("setDormer keeps the fields not given", () => {
    const r = unwrap(execute(withDormer(), { type: "setDormer", id: ROW.id, height: 2.3 }));
    expect(r.doc.dormers[ROW.id]).toEqual({ ...ROW, height: 2.3 });
  });

  it("setDormer on an unknown ID is not found", () => {
    expect(execute(withDormer(), { type: "setDormer", id: "nope", w: 3 }).ok).toBe(false);
  });
});

describe("dormerViews", () => {
  it("gives AC-01's depth, its front on the box's lower edge centred at at", () => {
    const [view] = dormerViews(withDormer());
    const depth = (2.2 - 0.8) / (1 - tan(5));
    expect(view?.depth).toBeCloseTo(depth, 3);
    expect(view?.front).toEqual([{ x: 3, y: 0 }, { x: 5, y: 0 }]);
    expect(view?.rect.map((p) => ({ x: +p.x.toFixed(3), y: +p.y.toFixed(3) }))).toEqual([
      { x: 3, y: 0 }, { x: 5, y: 0 }, { x: 5, y: +depth.toFixed(3) }, { x: 3, y: +depth.toFixed(3) },
    ]);
    expect(view?.backHeight).toBeCloseTo(0.8 + depth, 3); // on the main slope at 45°
  });

  it("a dormer on the upper slope runs down from the box's upper edge", () => {
    const doc: Document = { ...attic(), dormers: { [ROW.id]: { ...ROW, falls: "+y" } } };
    const [view] = dormerViews(doc);
    expect(view?.front).toEqual([{ x: 5, y: 6 }, { x: 3, y: 6 }]);
    expect(view?.rect[2]?.y).toBeCloseTo(6 - (2.2 - 0.8) / (1 - tan(5)), 3);
  });

  it("its plane is the front's height at the front, rising at its pitch", () => {
    const [view] = dormerViews(withDormer());
    const at = (y: number): number => (view ? view.plane.c + view.plane.gx * 4 + view.plane.gy * y : Number.NaN);
    expect(at(0)).toBeCloseTo(2.2, 9);
    expect(at(1)).toBeCloseTo(2.2 + tan(5), 9);
  });

  it("skips a row under a flat ceiling", () => {
    expect(dormerViews({ ...withDormer(), ceilings: { [CEILING_ID]: { id: CEILING_ID, height: 2.5 } } })).toEqual([]);
  });
});
