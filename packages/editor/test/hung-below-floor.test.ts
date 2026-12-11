import { describe, expect, it } from "vitest";
import { placementRange, validateDocument, type Document, type Range } from "@fm/domain";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { ghost } from "./scene-readers";

// A hung light's ghost by a low eave (attic.27, AC-09 in the editor): the sample 6 × 4 room (outer box −0.1–6.1 ×
// −0.1–4.1) under an eave-0 gable at 45° falling −y, the ceiling over a point its distance from the nearer eave's outer
// face. The ghost is centred on the pointer.

const attic = (): Document => withCommands(roomDoc(), { type: "setCeiling", shape: "gable", falls: "-y", height: 0, pitch: 45 });

function open(doc: Document): FakeShell {
  expect(validateDocument(doc)).toEqual({ ok: true, value: undefined });
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "pickKind", kind: "globePendant" });
  return shell;
}

const mm = (r: Range | null | undefined): number[] => [r?.bottom, r?.top].map((v) => Math.round((v ?? NaN) * 1000) / 1000);
const placedRange = (shell: FakeShell): Range | null => {
  const doc = shell.doc();
  const p = Object.values(doc.placements)[0];
  return p ? placementRange(doc, p.id) : null;
};

describe("a hung light's ghost by a low eave (attic AC-09)", () => {
  it("0.60 m in from the eave the ghost is red and a click toasts the reason, placing nothing", () => {
    const shell = open(attic());
    const at = { x: 3, y: 0.5 };
    shell.moveTo(at);
    expect(ghost(shell)?.fits).toBe(false);
    shell.click(at);
    expect(shell.view().toast).toBe("Globe pendant would hang below the floor here");
    expect(shell.doc().placements).toEqual({});
  });

  it("1.50 m in it is green and places 0.55–1.35", () => {
    const shell = open(attic());
    const at = { x: 3, y: 1.4 };
    shell.moveTo(at);
    expect(ghost(shell)?.fits).toBe(true);
    expect(mm(ghost(shell)?.range)).toEqual([0.55, 1.35]);
    shell.click(at);
    expect(mm(placedRange(shell))).toEqual([0.55, 1.35]);
  });
});
