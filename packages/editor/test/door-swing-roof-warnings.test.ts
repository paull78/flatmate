import { describe, expect, it } from "vitest";
import type { Command, Document } from "@fm/domain";
import { floorView } from "../src/view/plan-view";
import { warningRows } from "../src/view/warnings";
import { roomDoc, withCommands } from "./builders";

// A door's swing blocked by the roof in the editor (sweep.03, AC-08): roomDoc's 6 × 4 room under a 45° gable falling −y
// from 1.20 m, a partition across the slope at y 1.6 (ceiling 2.70 there). A door 0.80 wide with its head at 2.10
// swinging down the slope reaches a 1.90 m ceiling: "Door's swing is blocked by the roof"; swinging up, no row.

const gable: Command = { type: "setCeiling", shape: "gable", falls: "-y", height: 1.2, pitch: 45 };
const partition: Command = { type: "addWall", opId: "p", from: { at: { x: 0, y: 1.6 } }, to: { at: { x: 6, y: 1.6 } } };
const across = (doc: Document): string =>
  Object.keys(doc.walls).find((id) => [doc.walls[id]?.a, doc.walls[id]?.b].every((j) => Math.abs((doc.joints[j ?? ""]?.y ?? 0) - 1.6) < 1e-9)) ?? "";
const rows = (doc: Document): [string, unknown][] => warningRows(doc, floorView(doc, "s0")).filter((r) => r.text.includes("swing")).map((r) => [r.text, r.ref]);

describe("a door's swing under the roof in the warnings (AC-08)", () => {
  it("one side's swing runs down the slope and is listed, selecting the door; the other is not", () => {
    const base = withCommands(roomDoc(), gable, partition);
    const wall = across(base);
    const listed = (["left", "right"] as const).map((side) =>
      rows(withCommands(base, { type: "addOpening", opId: "d", wall, kind: "swing", offset: 1, width: 0.8, sill: 0, head: 2.1, side })));
    expect(listed.filter((r) => r.length > 0)).toEqual([[["Door's swing is blocked by the roof", { table: "openings", id: "d/d0" }]]]);
  });

  it("a sliding door there lists nothing", () => {
    const base = withCommands(roomDoc(), gable, partition);
    expect(rows(withCommands(base, { type: "addOpening", opId: "d", wall: across(base), kind: "sliding", offset: 1, width: 0.8, sill: 0, head: 2.1 }))).toEqual([]);
  });
});
