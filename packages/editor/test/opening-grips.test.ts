import { describe, expect, it } from "vitest";
import type { Command, Document, OpeningKind } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { hitTest } from "../src/tools/hit-test";
import { handles, type Handle } from "../src/view/handles";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { north } from "./kit";

// An opening's end grips (AC-01, AC-07; opendrag.01): a selected door, window or doorway shows a grip at each end of
// its span on its wall, hit before its body, its wall and the joints; an opening too short on screen has its grips just
// past its ends, so its middle stays the body. The 6 × 4 room's north wall runs along y 4; the default zoom is 80 px/m.

/** `kind` on the north wall from x0 to x1, whichever way the wall runs. */
function onNorth(doc: Document, opId: string, x0: number, x1: number, kind: OpeningKind = "window", extra: Partial<Extract<Command, { type: "addOpening" }>> = {}): Document {
  const wall = north(doc);
  const ax = doc.joints[doc.walls[wall]?.a ?? ""]?.x ?? 0;
  return withCommands(doc, { type: "addOpening", opId, wall, kind, offset: ax === 0 ? x0 : ax - x1, width: Math.round((x1 - x0) * 1000) / 1000, ...extra });
}
function selected(doc: Document, id: string): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "selectEntity", ref: { table: "openings", id } });
  return shell;
}
const ends = (shell: FakeShell): Extract<Handle, { kind: "openingEnd" }>[] => handles(shell.state, shell.doc()).flatMap((h) => (h.kind === "openingEnd" ? [h] : []));
const xs = (shell: FakeShell): number[] => ends(shell).map((h) => Math.round(h.at.x * 1000) / 1000).sort((a, b) => a - b);
const hitKind = (shell: FakeShell, p: Point): string | undefined => {
  const hit = hitTest(shell.state, p);
  return hit?.handle?.kind ?? hit?.ref.table;
};

describe("an opening's end grips (AC-01, AC-07)", () => {
  it("a selected window shows a grip at each end of its span on its wall; an unselected one shows none", () => {
    const doc = onNorth(roomDoc(), "w", 2, 3);
    expect(ends(FakeShell.withDocument(doc))).toEqual([]);
    const shell = selected(doc, "w/d0");
    expect(xs(shell)).toEqual([2, 3]);
    expect(ends(shell).every((h) => Math.abs(h.at.y - 4) < 1e-9)).toBe(true);
    expect(new Set(ends(shell).map((h) => h.end))).toEqual(new Set(["a", "b"]));
  });

  it("the grips are hit before the opening's body and its wall; the middle is the body", () => {
    const shell = selected(onNorth(roomDoc(), "w", 2, 3), "w/d0");
    expect(hitKind(shell, { x: 2, y: 4 })).toBe("openingEnd");
    expect(hitKind(shell, { x: 3.04, y: 4.05 })).toBe("openingEnd");
    expect(hitKind(shell, { x: 2.5, y: 4 })).toBe("openings");
  });

  it("a grip at a wall's end is hit before the corner's joint", () => {
    const shell = selected(onNorth(roomDoc(), "w", 0.1, 1.1), "w/d0");
    expect(hitKind(shell, { x: 0.1, y: 4 })).toBe("openingEnd");
  });

  it("an opening too short on screen has its grips just past its ends, and its middle is the body", () => {
    const shell = selected(onNorth(roomDoc(), "w", 2, 2.3), "w/d0"); // 0.30 m is 24 px, under the 32 px a side needs
    expect(xs(shell)).toEqual([1.9, 2.4]); // one hit radius, 8 px, out
    expect(hitKind(shell, { x: 2.15, y: 4 })).toBe("openings");
  });

  it("of a window stacked over a door, the selected one shows its grips alone", () => {
    const tall = withCommands(roomDoc(), { type: "setCeiling", height: 3.05 });
    const doc = onNorth(onNorth(tall, "d", 2, 2.8, "swing"), "w", 2, 2.8, "window", { sill: 2.4, head: 2.9 });
    const shell = selected(doc, "w/d0");
    expect(ends(shell).every((h) => h.openingId === "w/d0")).toBe(true);
    expect(ends(shell)).toHaveLength(2);
  });
});
