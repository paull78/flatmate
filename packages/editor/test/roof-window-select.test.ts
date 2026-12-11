import { describe, expect, it } from "vitest";
import type { Command, Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { hitTest } from "../src/tools/hit-test";
import { COLORS } from "../src/view/colors";
import type { Primitive } from "../src/view/scene-types";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { shellLayer } from "./scene-readers";

// Selecting a roof window (roofwin.09, .11, AC-04): as a deck hole is selected. Step 8 of the hit list, after room tags
// and before a hole, a deck and a labelled floor; a piece or a wall over it wins, and the right-click list always offers
// it; a press on it not selected alone acts as floor; box selection never takes it; selected, it holds a press under
// pieces. R toasts "A roof window follows its slope"; Cmd+D does nothing. roomDoc's room is 0–6 × 0–4.

const SKY = "sky/r0";
/** A shed falling −y with a Large window centred at (2, 2): 1.61–2.39 × about 1.49–2.51 on the plan. */
const withWindow = (...more: Command[]): Document =>
  withCommands(roomDoc(), { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 }, { type: "addRoofWindow", opId: "sky", at: { x: 2, y: 2 }, w: 0.78, l: 1.18 }, ...more);
/** A nightstand whose footprint (its `at` is the back edge) is 1.775–2.225 × 1.6–2.0, under the window. */
const bed: Command = { type: "placeObject", deck: null, opId: "bed", state: "s0", object: { kind: "nightstand" }, at: { x: 2, y: 2 } };
const ON_PIECE = { x: 2, y: 1.8 };
const rightClick = (s: FakeShell, p: Point): void => {
  s.moveTo(p);
  s.down(p, {}, 2);
  s.up(p, {}, 2);
};
const rows = (s: FakeShell): string[] => s.view().underPointer?.rows.map((r) => r.label) ?? [];
const coloured = (ps: readonly Primitive[], color: string): number => ps.filter((p) => p.kind === "segment" && p.color === color).length;

describe("selecting a roof window", () => {
  it("a click in it over empty floor selects it", () => {
    const shell = FakeShell.withDocument(withWindow());
    shell.click({ x: 2, y: 2.3 });
    expect(shell.state.selection).toEqual([{ table: "roofWindows", id: SKY }]);
  });

  it("over a piece the piece is selected, and the right-click list offers the window", () => {
    const shell = FakeShell.withDocument(withWindow(bed));
    shell.click(ON_PIECE);
    expect(shell.state.selection[0]?.table).toBe("placements");
    rightClick(shell, ON_PIECE);
    expect(rows(shell)).toContain("Roof window");
  });

  it("selected, it holds a press under a piece, so it can be dragged", () => {
    const shell = FakeShell.withDocument(withWindow(bed));
    expect(hitTest(shell.state, ON_PIECE)?.ref.table).toBe("placements");
    shell.ui({ type: "selectEntity", ref: { table: "roofWindows", id: SKY } });
    expect(hitTest(shell.state, ON_PIECE)?.ref).toEqual({ table: "roofWindows", id: SKY });
  });

  it("over a piece, clicks cycle the piece, the window, the piece (roofpick AC-01)", () => {
    const shell = FakeShell.withDocument(withWindow(bed));
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      shell.click(ON_PIECE);
      seen.push(shell.state.selection.map((r) => r.table).join());
    }
    expect(seen).toEqual(["placements", "roofWindows", "placements"]);
  });

  it("with a hole under them too: the piece, the window, the hole, the piece (roofpick AC-02)", () => {
    const doc = withWindow(
      { type: "addDeck", opId: "plat", preset: "platform", at: { x: 2, y: 2 }, w: 2, d: 2 },
      { type: "addDeckHole", opId: "well", deck: "plat/k0", at: { x: 2, y: 1.8 }, w: 0.8, d: 0.8 },
      bed,
    );
    const shell = FakeShell.withDocument(doc);
    const seen: string[] = [];
    for (let i = 0; i < 4; i++) {
      shell.click(ON_PIECE);
      seen.push(shell.state.selection.map((r) => r.table).join());
    }
    expect(seen).toEqual(["placements", "roofWindows", "deckHoles", "placements"]);
  });

  it("a dormer under a piece: the piece, the dormer, the piece (roofpick AC-03)", () => {
    const doc = withCommands(roomDoc(),
      { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 },
      { type: "addDormer", opId: "dm", falls: "-y", at: 3, w: 1.6, pitch: 5 },
      { type: "placeObject", deck: null, opId: "desk", state: "s0", object: { kind: "nightstand" }, at: { x: 3, y: 0.5 } });
    const shell = FakeShell.withDocument(doc);
    const seen: string[] = [];
    for (let i = 0; i < 3; i++) {
      shell.click({ x: 3, y: 0.3 });
      seen.push(shell.state.selection.map((r) => r.table).join());
    }
    expect(seen).toEqual(["placements", "dormers", "placements"]);
  });

  it("not selected, a press on it and a drag draws a box; box selection never takes it", () => {
    const shell = FakeShell.withDocument(withWindow());
    shell.moveTo({ x: 1.0, y: 1.0 });
    shell.down({ x: 1.0, y: 1.0 });
    for (const p of [{ x: 1.5, y: 1.5 }, { x: 2.5, y: 2.5 }, { x: 3, y: 3 }]) shell.moveTo(p);
    shell.up({ x: 3, y: 3 });
    expect(shell.state.selection.some((r) => r.table === "roofWindows")).toBe(false);
    shell.moveTo({ x: 2, y: 2.3 });
    shell.down({ x: 2, y: 2.3 });
    shell.moveTo({ x: 2.6, y: 2.8 });
    shell.moveTo({ x: 3.2, y: 3.2 });
    expect(shell.state.tool.name === "select" ? shell.state.tool.state.kind : null).toBe("box");
    shell.up({ x: 3.2, y: 3.2 });
    expect(shell.state.selection.some((r) => r.table === "roofWindows")).toBe(false);
  });

  it("hit order: a room tag over it wins; it wins over a hole under it", () => {
    const doc = withWindow();
    const tagAt = Object.values(doc.zoneLabels)[0]?.at;
    if (tagAt) {
      const tagged = withCommands(doc, { type: "setRoofWindow", id: SKY, at: tagAt });
      const shell = FakeShell.withDocument(tagged);
      shell.click(tagAt);
      expect(shell.state.selection[0]?.table).toBe("zoneLabels");
    }
    const holed = withCommands(doc,
      { type: "addDeck", opId: "plat", preset: "platform", at: { x: 2, y: 2 }, w: 2, d: 2 },
      { type: "addDeckHole", opId: "well", deck: "plat/k0", at: { x: 2, y: 2 }, w: 0.6, d: 0.6 });
    const shell = FakeShell.withDocument(holed);
    shell.click({ x: 2, y: 2 });
    expect(shell.state.selection).toEqual([{ table: "roofWindows", id: SKY }]);
    rightClick(shell, { x: 2, y: 2 });
    expect(rows(shell).indexOf("Roof window")).toBeLessThan(rows(shell).indexOf("Hole"));
  });

  it("R toasts 'A roof window follows its slope' and changes nothing", () => {
    const shell = FakeShell.withDocument(withWindow());
    shell.click({ x: 2, y: 2.3 });
    const before = shell.doc();
    shell.key("r");
    expect(shell.view().toast).toBe("A roof window follows its slope");
    expect(shell.doc()).toBe(before);
  });

  it("Cmd+D does nothing", () => {
    const shell = FakeShell.withDocument(withWindow());
    shell.click({ x: 2, y: 2.3 });
    const before = shell.doc();
    shell.key("d", { meta: true });
    expect(shell.doc()).toBe(before);
    expect(shell.state.selection).toEqual([{ table: "roofWindows", id: SKY }]);
  });

  it("selected or hovered, it draws in the selection colour", () => {
    const shell = FakeShell.withDocument(withWindow());
    const shown = (): Primitive[] => (["overheads", "deckLabels", "overlays"] as const).flatMap((n) => [...shellLayer(shell, n)]);
    expect(coloured(shown(), COLORS.wallSelected)).toBe(0);
    shell.click({ x: 2, y: 2.3 });
    expect(coloured(shown(), COLORS.wallSelected)).toBeGreaterThanOrEqual(8);
  });

  it("selectable at a loft's level too", () => {
    const shell = FakeShell.withDocument(withWindow({ type: "addDeck", opId: "loft", preset: "loft", at: { x: 4.5, y: 2 }, w: 2, d: 1.75 }));
    shell.ui({ type: "setViewedLevel", deck: "loft/k0" });
    shell.click({ x: 2, y: 2.3 });
    expect(shell.state.selection).toEqual([{ table: "roofWindows", id: SKY }]);
  });
});
