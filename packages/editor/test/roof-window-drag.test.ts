import { describe, expect, it } from "vitest";
import { roofWindowView, type Command, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { handles } from "../src/view/handles";
import { refusedPlaces } from "../src/view/refused-overlay";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { roofWindow } from "./kit";

// Moving and resizing a roof window (roofwin.09, .12, AC-04): a drag by the snap step, its sides landing on the box's
// edges and other windows' sides, never on the ridge; Ctrl neither steps nor snaps; arrows nudge; side grips resize it
// along its slope's axes, never under 0.30 m; each release one setRoofWindow and one undo step. roomDoc's outer box is
// −0.1…6.1 × −0.1…4.1; the snap tolerance is 10 px, 0.125 m at 80 px/m.

const SKY = "sky/r0";
/** A shed falling −y at 30°: a Large window at (2, 2), 1.61–2.39 across x and 1.18 × cos 30 = 1.02 along y. */
const shed = (...more: Command[]): Document => withCommands(roomDoc(), { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 }, roofWindow("sky", 2, 2), ...more);
/** A gable falling −y at 35° (ridge at y 2.00): a Medium window on the lower slope at (2, 1), 0.98 × cos 35 = 0.80 along y. */
const gable = (): Document => withCommands(roomDoc(), { type: "setCeiling", shape: "gable", pitch: 35, falls: "-y", height: 2.3 }, roofWindow("sky", 2, 1, 0.78, 0.98));
const win = (shell: FakeShell) => {
  const v = roofWindowView(shell.doc(), SKY);
  return v ? { at: v.at, w: v.w, l: v.l } : null;
};
function selected(doc: Document): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "setSnapStep", step: 0.05 });
  shell.ui({ type: "selectEntity", ref: { table: "roofWindows", id: SKY } });
  return shell;
}
function drag(shell: FakeShell, from: Point, to: Point, ctrl = false): void {
  shell.moveTo(from, { ctrl });
  shell.down(from, { ctrl });
  for (let i = 1; i <= 5; i++) shell.moveTo({ x: from.x + ((to.x - from.x) * i) / 5, y: from.y + ((to.y - from.y) * i) / 5 }, { ctrl });
  shell.up(to, { ctrl });
}

describe("dragging a roof window", () => {
  it("moves by the snap step, and a side near the box's edge lands on it; one undo step", () => {
    // By the step its centre would be at x 0.30, its left side at −0.09: within the tolerance of the box's −0.10.
    const shell = selected(shed());
    drag(shell, { x: 2, y: 2 }, { x: 0.3, y: 2 });
    expect(win(shell)?.at).toEqual({ x: 0.29, y: 2 });
    expect(shell.state.undo.past).toHaveLength(1);
  });

  it("a side near another window's side lands on it", () => {
    // By the step its right side would be at 3.64, over the other's left side at 3.61: it lands touching.
    const shell = selected(shed(roofWindow("other", 4, 2)));
    drag(shell, { x: 2, y: 2 }, { x: 3.25, y: 2 });
    expect(win(shell)?.at).toEqual({ x: 3.22, y: 2 });
  });

  it("never lands on the ridge (roofwin.12)", () => {
    // By the step its upper side would be at 1.95, 0.05 below the ridge: it stays there.
    const shell = selected(gable());
    drag(shell, { x: 2, y: 1 }, { x: 2, y: 1.55 });
    expect(win(shell)?.at).toEqual({ x: 2, y: 1.55 });
  });

  it("with Ctrl it neither steps nor snaps", () => {
    const shell = selected(shed());
    drag(shell, { x: 2, y: 2 }, { x: 0.303, y: 2 }, true);
    expect(win(shell)?.at).toEqual({ x: 0.303, y: 2 });
  });

  it("a drag onto the hipped end snaps with that end's sizes and takes its slope", () => {
    // Hipped on the left, the hip lines run from the box's corners at 45° to (2, 2). A Medium window from the long slope:
    // on the hipped end its plan size along x is 0.98 × cos 35 = 0.803, so its left side lands on the box's −0.10 with
    // the centre at 0.301; the long slope's half, 0.39, would give 0.29.
    const doc = withCommands(roomDoc(), { type: "setCeiling", shape: "gable", pitch: 35, falls: "-y", height: 2.3, ends: "hipStart" }, roofWindow("sky", 3, 0.8, 0.78, 0.98));
    const shell = selected(doc);
    drag(shell, { x: 3, y: 0.8 }, { x: 0.3, y: 2 });
    expect(win(shell)?.at).toEqual({ x: 0.301, y: 2 });
    expect(shell.doc().roofWindows[SKY]?.falls).toBe("-x");
  });

  it("a refused move onto the hipped end is outlined with that end's sizes, as the move would store it", () => {
    // From the long slope to (1.0, 1.2) on the hipped end, across the hip x = y: refused, its rectangle 0.98 × cos 35 =
    // 0.803 along x and 0.78 along y, the slope there, not the stored one's 0.78 × 0.803.
    const doc = withCommands(roomDoc(), { type: "setCeiling", shape: "gable", pitch: 35, falls: "-y", height: 2.3, ends: "hipStart" }, roofWindow("sky", 3, 0.8, 0.78, 0.98));
    const lines = refusedPlaces(doc, { kind: "roofWindow", roofWindowId: SKY }, { kind: "roofWindowMove", at: { x: 1.0, y: 1.2 } }, [], "s0");
    const points = lines.flatMap((p) => (p.kind === "segment" ? [p.a, p.b] : []));
    expect(points).toHaveLength(8);
    const span = (v: number[]): number => Math.max(...v) - Math.min(...v);
    expect(span(points.map((p) => p.x))).toBeCloseTo(0.98 * Math.cos((35 * Math.PI) / 180), 9);
    expect(span(points.map((p) => p.y))).toBeCloseTo(0.78, 9);
  });

  it("across the ridge it is refused, and the window stays", () => {
    const shell = selected(gable());
    drag(shell, { x: 2, y: 1 }, { x: 2, y: 2 });
    expect(win(shell)?.at).toEqual({ x: 2, y: 1 });
    expect(shell.state.undo.past).toHaveLength(0);
  });
});

describe("nudging and resizing", () => {
  it("arrows nudge it by 1 cm, Shift by 10 cm, as one setRoofWindow", () => {
    const shell = selected(shed());
    for (let i = 0; i < 3; i++) shell.key("ArrowLeft");
    shell.key("ArrowUp", { shift: true });
    shell.host.advance(400);
    shell.fireTimer("nudge");
    expect(win(shell)?.at).toEqual({ x: 1.97, y: 2.1 });
    expect(shell.state.undo.past).toHaveLength(1);
  });

  it("four side grips; across the slope the width stops at 0.30", () => {
    const shell = selected(shed());
    const grips = handles(shell.state, shell.doc()).filter((h) => h.kind === "roofWindowSide");
    expect(grips).toHaveLength(4);
    const right = grips.find((h) => h.kind === "roofWindowSide" && h.side === "right");
    if (!right) throw new Error("no right grip");
    drag(shell, right.at, { x: right.at.x - 2, y: right.at.y });
    expect(win(shell)).toEqual({ at: { x: 1.76, y: 2 }, w: 0.3, l: 1.18 }); // the left side stays at 1.61
    expect(shell.state.undo.past).toHaveLength(1);
  });

  it("along the slope the grip sets the true length, stopping at 0.30", () => {
    const shell = selected(shed());
    const back = handles(shell.state, shell.doc()).find((h) => h.kind === "roofWindowSide" && h.side === "back");
    if (!back) throw new Error("no back grip");
    drag(shell, back.at, { x: back.at.x, y: back.at.y - 2 });
    expect(win(shell)?.l).toBe(0.3);
    expect(win(shell)?.w).toBe(0.78);
  });

  it("along the slope a plan stretch of 0.10 m adds 0.10 / cos(pitch) to the length, to the centimetre", () => {
    const shell = selected(shed());
    shell.ui({ type: "setSnapStep", step: 0.01 });
    const back = handles(shell.state, shell.doc()).find((h) => h.kind === "roofWindowSide" && h.side === "back");
    if (!back) throw new Error("no back grip");
    drag(shell, back.at, { x: back.at.x, y: back.at.y + 0.1 }, true);
    expect(win(shell)?.l).toBe(Math.round((1.18 + 0.1 / Math.cos(Math.PI / 6)) * 100) / 100);
  });
});

describe("the Opening tool's preview snaps as a drag does", () => {
  it("near the box's edge it lands on it", () => {
    const shell = FakeShell.withDocument(withCommands(roomDoc(), { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 }));
    shell.ui({ type: "pickOpeningKind", kind: "roofWindow" });
    shell.moveTo({ x: 0.3, y: 2 });
    const t = shell.state.tool;
    expect(t.name === "opening" ? t.state.roofWindow?.view.at : null).toEqual({ x: 0.29, y: 2 });
  });
});
