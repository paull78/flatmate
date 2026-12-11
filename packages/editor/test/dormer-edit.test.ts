import { describe, expect, it } from "vitest";
import { dormerView, type Command, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { COLORS } from "../src/view/colors";
import { handles } from "../src/view/handles";
import type { Primitive } from "../src/view/scene-types";
import { roomDoc, wallBetween, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { shellLayer } from "./scene-readers";

// Selecting and editing a dormer (dormers.12, AC-11): a click selects it; dragged, it slides along its eave only,
// carrying its window; a side grip moves that cheek with the other fixed; arrows nudge it along the eave; Properties'
// Width, Front height and Pitch each commit one setDormer, Depth read only; Delete removes it with its window, the toast
// saying so. The shed falls toward −y, 2.50 at its eave; the dormer spans x 2.20…3.80 from the box's edge at y −0.10,
// front 2.80, 5°: about 0.61 m deep. roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

const ID = "dm/m0";
const IN = { x: 3, y: 0.3 }; // over the room's floor, inside the dormer
const base = (): Document => withCommands(roomDoc(), { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 });
const withDormer = (...more: Command[]): Document => withCommands(base(), { type: "addDormer", opId: "dm", falls: "-y", at: 3, w: 1.6, pitch: 5 }, ...more);
/** The window in its front: 1.00 wide from x 2.50 (the wall's offset reads the same from either end). */
const withWindow = (): Document => {
  const doc = withDormer();
  return withCommands(doc, { type: "addOpening", opId: "win", wall: wallBetween(doc, { x: 0, y: 0 }, { x: 6, y: 0 }), kind: "window", offset: 2.5, width: 1, sill: 1, head: 2.5 });
};
const row = (s: FakeShell) => {
  const v = dormerView(s.doc(), ID);
  return v ? { at: v.at, w: v.w, height: v.height, pitch: v.pitch } : null;
};
function selected(doc: Document): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "setSnapStep", step: 0.05 });
  shell.ui({ type: "selectEntity", ref: { table: "dormers", id: ID } });
  return shell;
}
function drag(shell: FakeShell, from: Point, to: Point): void {
  shell.moveTo(from);
  shell.down(from);
  for (let i = 1; i <= 5; i++) shell.moveTo({ x: from.x + ((to.x - from.x) * i) / 5, y: from.y + ((to.y - from.y) * i) / 5 });
  shell.up(to);
}
const coloured = (ps: readonly Primitive[], color: string): number => ps.filter((p) => p.kind === "segment" && p.color === color).length;

describe("selecting a dormer", () => {
  it("a click in it selects it", () => {
    const shell = FakeShell.withDocument(withDormer());
    shell.click(IN);
    expect(shell.state.selection).toEqual([{ table: "dormers", id: ID }]);
  });

  it("the right-click list names it Dormer", () => {
    const shell = FakeShell.withDocument(withDormer());
    shell.moveTo(IN);
    shell.down(IN, {}, 2);
    shell.up(IN, {}, 2);
    expect(shell.view().underPointer?.rows.map((r) => r.label)).toContain("Dormer");
  });

  it("selected, it draws in the selection colour", () => {
    const shell = selected(withDormer());
    const shown = (["overheads", "deckLabels", "overlays"] as const).flatMap((n) => [...shellLayer(shell, n)]);
    expect(coloured(shown, COLORS.wallSelected)).toBeGreaterThanOrEqual(4);
  });
});

describe("dragging a dormer (AC-11)", () => {
  it("slides along its eave only, carrying its window; one undo step", () => {
    const shell = selected(withWindow());
    drag(shell, IN, { x: 4, y: 0.9 });
    expect(row(shell)?.at).toBe(4);
    expect(Object.values(shell.doc().openings)[0]?.offset).toBeCloseTo(3.5, 9);
    expect(shell.state.undo.past).toHaveLength(1);
  });

  it("a side grip moves that cheek with the other fixed", () => {
    const shell = selected(withDormer());
    const grip = handles(shell.state, shell.doc()).find((h) => h.kind === "dormerSide" && h.end === "hi");
    if (!grip) throw new Error("no grip");
    drag(shell, grip.at, { x: grip.at.x + 0.4, y: grip.at.y });
    expect(row(shell)).toMatchObject({ at: 3.2, w: 2 });
  });

  it("a refused drag leaves it where it was", () => {
    const shell = selected(withDormer());
    drag(shell, IN, { x: 5.8, y: 0.3 }); // its front past the box's end
    expect(row(shell)?.at).toBe(3);
    expect(shell.state.undo.past).toHaveLength(0);
  });

  it("arrows nudge it along the eave by 1 cm; the cross arrows do nothing", () => {
    const shell = selected(withDormer());
    shell.key("ArrowRight");
    shell.key("ArrowUp");
    shell.host.advance(400);
    shell.fireTimer("nudge");
    expect(row(shell)?.at).toBe(3.01);
    expect(shell.state.undo.past).toHaveLength(1);
  });
});

describe("a dormer's Properties (AC-11)", () => {
  const fields = (shell: FakeShell) => {
    const p = shell.view().properties;
    return p.kind === "dormer" ? p.fields : [];
  };

  it("Width, Front height and Pitch, and Depth read only", () => {
    const shell = selected(withDormer());
    const byId = (id: string) => fields(shell).find((f) => f.id === id);
    expect([byId("width")?.value, byId("height")?.value, byId("pitch")?.value]).toEqual(["1.60", "2.80", "5"]);
    expect(byId("depth")?.readOnly).toBe(true);
  });

  it("each typed value is one setDormer and one undo step", () => {
    const shell = selected(withDormer());
    shell.ui({ type: "setField", fieldId: "width", value: "2" });
    shell.ui({ type: "setField", fieldId: "height", value: "2.9" });
    shell.ui({ type: "setField", fieldId: "pitch", value: "8" });
    expect(row(shell)).toEqual({ at: 3, w: 2, height: 2.9, pitch: 8 });
    expect(shell.state.undo.past).toHaveLength(3);
  });

  it("Delete removes it and its window, the toast saying so; undo brings both back", () => {
    const shell = selected(withWindow());
    shell.key("Delete");
    expect(row(shell)).toBeNull();
    expect(shell.doc().openings).toEqual({});
    expect(shell.view().toast).toBe("Deleted the dormer and 1 window");
    shell.ui({ type: "undo" });
    expect(row(shell)?.at).toBe(3);
    expect(Object.keys(shell.doc().openings)).toHaveLength(1);
  });
});
