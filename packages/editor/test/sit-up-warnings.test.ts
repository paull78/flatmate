import { describe, expect, it } from "vitest";
import { sitUpArea, type Command, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { floorView } from "../src/view/plan-view";
import { shownWarnings, warningRows } from "../src/view/warnings";
import { roomDoc, withCommands } from "./builders";

// A bed's sit-up room in the editor (headuse.03, AC-03, AC-08): blocked by the roof, it is listed as "Bed's sit-up room"
// and drawn as a blocked zone over the bed's head strip; the row selects the bed. roomDoc's room is 0–6 × 0–4 under a
// shed falling −y at 30° from 1.20 m at the box (y −0.1): a bed's head at y 0.3 is under 1.43 m, short of its 1.45 m.

const lowShed: Command = { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 1.2 };
const bed = (at: Point, rotation: number): Command => ({ type: "placeObject", linked: false, deck: null, opId: "bd", state: "s0", object: { kind: "bed" }, at, rotation });
const view = (doc: Document) => floorView(doc, "s0");
const sitUpRows = (doc: Document) => warningRows(doc, view(doc)).filter((r) => r.text.includes("sit-up"));

describe("a bed's sit-up room in the warnings", () => {
  it("with its head toward the eave: \"Bed's sit-up room is blocked by the roof\", its ring the head strip (AC-03, AC-08)", () => {
    const doc = withCommands(roomDoc(), lowShed, bed({ x: 3, y: 0.3 }, 180));
    const id = Object.keys(doc.placements)[0] ?? "";
    expect(sitUpRows(doc).map((r) => [r.text, r.ref])).toEqual([["Bed's sit-up room is blocked by the roof", { table: "placements", id }]]);
    const shown = shownWarnings(doc, view(doc)).filter((w) => w.zone.table === "placements" && w.zone.side === "sitUp");
    expect(shown.map((w) => w.ring)).toEqual([sitUpArea(doc, id)]);
  });

  it("with its head toward the room, no sit-up row and no ring (AC-08)", () => {
    const doc = withCommands(roomDoc(), lowShed, bed({ x: 3, y: 3.9 }, 0));
    expect(sitUpRows(doc)).toEqual([]);
    expect(shownWarnings(doc, view(doc)).filter((w) => w.zone.table === "placements" && w.zone.side === "sitUp")).toEqual([]);
  });
});
