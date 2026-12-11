import { describe, expect, it } from "vitest";
import { balconyZone, type Command, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { COLORS } from "../src/view/colors";
import { floorView } from "../src/view/plan-view";
import type { Primitive } from "../src/view/scene-types";
import { shownWarnings, warningMarks, warningRows } from "../src/view/warnings";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";

// A balcony roof window's zone in the editor's warnings (balconywin.02, AC-02): blocked, it counts, marks and lists like
// any zone, in its layout only, its ring the zone, and its row selects the window. roomDoc's room is 0–6 × 0–4.

const SKY = "sky/r0";
/** A shed falling −y with a balcony window centred at (2, 2), 0.94 × 1.18: its zone x 1.53–2.47, y about 1.49–2.39. */
const withBalcony = (...more: Command[]): Document =>
  withCommands(roomDoc(),
    { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 },
    { type: "addRoofWindow", opId: "sky", at: { x: 2, y: 2 }, w: 0.94, l: 1.18, windowType: "balcony" },
    ...more);
const stool = (opId: string, at: Point, state = "s0"): Command => ({ type: "placeObject", linked: false, deck: null, opId, state, object: { kind: "stool" }, at, rotation: 0 });
const IN_ZONE = { x: 2, y: 1.8 };
const glyphs = (ps: readonly Primitive[]) => ps.filter((p) => p.kind === "text" && p.color === COLORS.warningGlyph);

describe("a balcony window's zone in the warnings", () => {
  it("a piece in the zone raises the count, a mark and a row naming the window", () => {
    const doc = withBalcony(stool("st", IN_ZONE));
    const view = floorView(doc, "s0");
    expect(warningRows(doc, view).map((r) => r.text)).toEqual(["Balcony roof window's floor is blocked by Stool"]);
    expect(glyphs(warningMarks(doc, view, 80))).toHaveLength(1);
    expect(shownWarnings(doc, view)[0]?.ring).toEqual(balconyZone(doc, SKY));
    expect(FakeShell.withDocument(doc).view().warnings.rows).toHaveLength(1);
    // The same stool outside the zone: nothing.
    const clear = withBalcony(stool("st", { x: 4.5, y: 3 }));
    expect(warningRows(clear, floorView(clear, "s0"))).toEqual([]);
  });

  it("a plain window's floor is never listed", () => {
    const plain = withCommands(roomDoc(),
      { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 },
      { type: "addRoofWindow", opId: "sky", at: { x: 2, y: 2 }, w: 0.94, l: 1.18 },
      stool("st", IN_ZONE));
    expect(warningRows(plain, floorView(plain, "s0"))).toEqual([]);
  });

  it("shows in the piece's layout only", () => {
    const doc = withBalcony({ type: "addState", opId: "n", name: "Night" }, stool("st", IN_ZONE));
    const shell = FakeShell.withDocument(doc);
    expect(shell.view().warnings.rows.map((r) => r.text)).toEqual(["Balcony roof window's floor is blocked by Stool"]);
    shell.ui({ type: "setActiveState", id: "n/s0" });
    expect(shell.view().warnings.rows).toEqual([]);
  });

  it("selecting its row selects the roof window", () => {
    const shell = FakeShell.withDocument(withBalcony(stool("st", IN_ZONE)));
    const row = shell.view().warnings.rows[0];
    if (!row) throw new Error("no row");
    expect(row.ref).toEqual({ table: "roofWindows", id: SKY });
    shell.ui({ type: "selectEntity", ref: row.ref });
    expect(shell.state.selection).toEqual([{ table: "roofWindows", id: SKY }]);
    expect(shell.view().properties.kind).toBe("roofWindow");
  });
});
