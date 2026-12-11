import { describe, expect, it } from "vitest";
import { useZones, type Command, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { floorView } from "../src/view/plan-view";
import { shownWarnings, warningRows } from "../src/view/warnings";
import { roomDoc, withCommands } from "./builders";

// The roof in the editor's warnings (headuse.02, AC-01, AC-08): a use zone under too little headroom is listed as blocked
// by the roof and drawn as any blocked zone, its ring the zone. roomDoc's walls run 0–6 × 0–4 (outer box −0.1 to 6.1 ×
// −0.1 to 4.1); the shed falls −y at 30° from 1.20 m at the box, so its 2.00 m line is at y 0.8 × √3 − 0.1 = 1.29.

const lowShed: Command = { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 1.2 };
const sofa = (at: Point): Command => ({ type: "placeObject", linked: false, deck: null, opId: "so", state: "s0", object: { kind: "sofa" }, at, rotation: 0 });
const rows = (doc: Document): string[] => warningRows(doc, floorView(doc, "s0")).map((r) => r.text);

describe("the roof in the warnings", () => {
  it("a sofa whose front zone crosses the 2.00 line lists \"Sofa's front is blocked by the roof\" (AC-01)", () => {
    const doc = withCommands(roomDoc(), lowShed, sofa({ x: 3, y: 1.9 }));
    expect(rows(doc)).toEqual(["Sofa's front is blocked by the roof"]);
  });

  it("its ring is the front zone, drawn as any blocked zone (AC-08)", () => {
    const doc = withCommands(roomDoc(), lowShed, sofa({ x: 3, y: 1.9 }));
    const front = [...useZones(doc).values()][0]?.find((z) => z.side === "front")?.quad;
    const shown = shownWarnings(doc, floorView(doc, "s0"));
    expect(shown.map((w) => [w.ring, w.blockers])).toEqual([[front, [{ kind: "roof" }]]]);
  });

  it("moved so its zone lies inside the line, it has no row", () => {
    expect(rows(withCommands(roomDoc(), lowShed, sofa({ x: 3, y: 3.3 })))).toEqual([]);
  });
});
