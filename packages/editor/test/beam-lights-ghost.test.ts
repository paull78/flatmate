import { describe, expect, it } from "vitest";
import { OBJECT_KINDS, lightOf, placementRange, validateDocument, type Command, type Document, type Range } from "@fm/domain";
import type { ObjectGhost } from "../src/tools/types";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";

// The Object tool's ghost of a hung light over a beam (beamlights.02, .06; AC-01 in the editor): drawn under the beam and
// placeable, at the range the piece gets once placed. The sample room is 6 × 4 (inner faces x 0.1–5.9, y 0.1–3.9); a
// Beam (2.40 × 0.15, 0.20 deep) crosses it at x 1.8–4.2, y 1.925–2.075.

const UNDER = { x: 3, y: 2 };
const beam: Command = { type: "placeObject", opId: "b", state: "s0", object: { kind: "beam" }, at: { x: 3, y: 2.075 }, deck: null };
const ceiling = (height: number): Command => ({ type: "setCeiling", height });

function open(doc: Document, kind: string): FakeShell {
  expect(validateDocument(doc)).toEqual({ ok: true, value: undefined });
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "pickKind", kind });
  return shell;
}

const ghost = (shell: FakeShell): ObjectGhost | null => (shell.state.tool.name === "object" ? shell.state.tool.state.ghost : null);
const mm = (r: Range | null | undefined): number[] => [r?.bottom, r?.top].map((v) => Math.round((v ?? NaN) * 1000) / 1000);
/** The range of the one piece of `kind` in the drawing, once placed. */
const placedRange = (shell: FakeShell, kind: string): Range | null => {
  const doc = shell.doc();
  const p = Object.values(doc.placements).find((q) => doc.objects[q.object]?.kind === kind);
  return p ? placementRange(doc, p.id) : null;
};
/** Every kind that hangs from beams, read from the kinds table so a new hung light joins by itself. */
const HUNG = OBJECT_KINDS.filter((k) => lightOf(k.id) === "ceiling" || lightOf(k.id) === "fan").map((k) => k.id);

describe("a hung light's ghost over a beam", () => {
  it("a Globe pendant's ghost under the beam is placeable at 1.50–2.30, and a click places it there", () => {
    const shell = open(withCommands(roomDoc(), beam), "globePendant");
    shell.moveTo(UNDER);
    expect(ghost(shell)?.fits).toBe(true);
    expect(mm(ghost(shell)?.range)).toEqual([1.5, 2.3]);
    shell.click(UNDER);
    expect(mm(placedRange(shell, "globePendant"))).toEqual([1.5, 2.3]);
  });

  it("a Cooker hood's ghost under the beam is red", () => {
    const shell = open(withCommands(roomDoc(), beam), "cookerHood");
    shell.moveTo(UNDER);
    expect(ghost(shell)?.fits).toBe(false);
  });

  it("a Globe pendant dragged from clear floor to under the beam drops to 1.50–2.30", () => {
    const shell = open(withCommands(roomDoc(), beam), "globePendant");
    const CLEAR = { x: 3, y: 3.2 };
    shell.click(CLEAR);
    expect(mm(placedRange(shell, "globePendant"))).toEqual([1.7, 2.5]);
    shell.key("Escape");
    shell.drag(CLEAR, UNDER);
    expect(mm(placedRange(shell, "globePendant"))).toEqual([1.5, 2.3]);
  });

  it("covers the six hung lights of today's table", () => {
    expect(HUNG).toHaveLength(6);
  });

  it.each(HUNG)("%s: the ghost's range over a beam is the range it gets once placed (under 2.70 m)", (kind) => {
    const shell = open(withCommands(roomDoc(), ceiling(2.7), beam), kind);
    shell.moveTo(UNDER);
    const g = ghost(shell);
    expect(g?.fits).toBe(true);
    expect(g?.range.top).toBeCloseTo(2.5, 6); // under the beam, not the ceiling
    shell.click(UNDER);
    expect(mm(placedRange(shell, kind))).toEqual(mm(g?.range));
  });
});
