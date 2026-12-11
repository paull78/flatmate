import { describe, expect, it } from "vitest";
import { roofWindowView, type Command, type Document } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { floorView } from "../src/view/plan-view";
import { warningRows } from "../src/view/warnings";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";

// A balcony window's low side off a wall's body (balconywin.28, AC-13): placing or dragging a balcony window, a low side
// on or over the body of a floor wall that crosses its fall, under the window's width, moves to that wall's room-side
// face, so the zone never starts in a wall. Plain windows and Ctrl are unchanged. roomDoc's walls are 0.20 m thick on
// the lines 0…6 × 0…4 (outer box −0.1…6.1 × −0.1…4.1), so the eave wall's body is y −0.10…0.10. The shed falls −y at
// 30°: a 2.52 m window is 2.52 × cos 30 = 2.182 m of plan, half 1.091.

const HALF = (2.52 * Math.cos(Math.PI / 6)) / 2;
const shed: Command = { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 };
const ghost = (shell: FakeShell) => {
  const t = shell.state.tool;
  return t.name === "opening" ? t.state.roofWindow : null;
};
function armed(kind: "balconyRoofWindow" | "roofWindow", ...more: Command[]): FakeShell {
  const shell = FakeShell.withDocument(withCommands(roomDoc(), shed, ...more));
  shell.ui({ type: "pickOpeningKind", kind });
  return shell;
}
/** The pointer that puts a 2.52 window's low side at y `low` (at x 3). */
const lowAt = (low: number, half = HALF): Point => ({ x: 3, y: low + half });

describe("placing a balcony window at the eave", () => {
  it("snapped to the eave, its low side lands on the eave wall's inner face, and its zone is not blocked", () => {
    const shell = armed("balconyRoofWindow");
    shell.moveTo(lowAt(-0.07)); // within the snap of the box's edge, −0.10
    expect(ghost(shell)?.view.rect.minY).toBeGreaterThanOrEqual(0.1);
    expect(ghost(shell)?.view.rect.minY).toBeLessThan(0.1011);
    shell.click(lowAt(-0.07));
    const id = Object.keys(shell.doc().roofWindows)[0] ?? "";
    expect(roofWindowView(shell.doc(), id)?.rect.minY).toBeGreaterThanOrEqual(0.1);
    expect(warningRows(shell.doc(), floorView(shell.doc(), "s0"))).toEqual([]);
  });

  it("a low side over the wall's body beyond the snap's reach still lands on the inner face", () => {
    const shell = armed("balconyRoofWindow");
    shell.moveTo(lowAt(0.04)); // 0.14 from the box's edge and 0.06 from the inner face: inside the body
    expect(ghost(shell)?.view.rect.minY).toBeGreaterThanOrEqual(0.1);
    expect(ghost(shell)?.view.rect.minY).toBeLessThan(0.1011);
  });

  it("a plain window at the eave keeps the box's edge", () => {
    const half = (1.18 * Math.cos(Math.PI / 6)) / 2;
    const shell = armed("roofWindow");
    shell.moveTo(lowAt(-0.07, half));
    expect(ghost(shell)?.view.rect.minY).toBeCloseTo(-0.1, 3);
  });

  it("with Ctrl the low side stays where the pointer puts it", () => {
    const shell = armed("balconyRoofWindow");
    shell.moveTo(lowAt(0.04), { ctrl: true });
    expect(ghost(shell)?.view.rect.minY).toBeCloseTo(0.04, 3);
  });
});

describe("dragging a balcony window onto a partition", () => {
  // A partition crossing the fall at y 1 from x 0 to 3: its body y 0.90…1.10.
  const partition: Command = { type: "addWall", opId: "p", from: { at: { x: 0, y: 1 } }, to: { at: { x: 3, y: 1 } } };
  const window = (x: number): Command => ({ type: "addRoofWindow", opId: "sky", at: { x, y: 1.2 }, w: 0.94, l: 2.52, windowType: "balcony" });
  function dragUp(doc: Document, x: number): number | undefined {
    const shell = FakeShell.withDocument(doc);
    shell.ui({ type: "setSnapStep", step: 0.05 });
    shell.ui({ type: "selectEntity", ref: { table: "roofWindows", id: "sky/r0" } });
    const from = { x, y: 1.2 };
    shell.moveTo(from);
    shell.down(from);
    for (let i = 1; i <= 5; i++) shell.moveTo({ x, y: 1.2 + (0.85 * i) / 5 });
    shell.up({ x, y: 2.05 });
    return roofWindowView(shell.doc(), "sky/r0")?.at.y;
  }

  it("a low side left over the partition's body lands on its uphill face", () => {
    // By the step its centre would be at 2.05, its low side at 0.959, inside the body: it moves to 1.10.
    expect(dragUp(withCommands(roomDoc(), shed, partition, window(1.5)), 1.5)).toBe(Math.ceil((1.1 + HALF) * 1000) / 1000); // rounded away from the wall
  });

  it("a partition beside it, not under its width, does not move it", () => {
    expect(dragUp(withCommands(roomDoc(), shed, partition, window(4.5)), 4.5)).toBe(2.05);
  });
});
