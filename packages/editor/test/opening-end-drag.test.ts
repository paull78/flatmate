import { describe, expect, it } from "vitest";
import { OPENING_KINDS, OPENING_KIND_IDS, openingGeometry, type Command, type Document, type OpeningKind } from "@fm/domain";
import type { Point } from "@fm/protocol";
import { COLORS } from "../src/view/colors";
import { handles, resizeLabelBox } from "../src/view/handles";
import { LOFT_ROOM_LOFT, loftRoomDoc, roomDoc, wallBetween, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { north } from "./kit";

// Dragging an opening's end grip (AC-02, AC-05, AC-06; opendrag.01 to .06): one setOpening on release, one undo
// step; Esc cancels with nothing sent; a refused drag draws red, says why, and changes nothing; the chain and the width
// label follow the drag. The north wall's centre line runs 0 to 6 from its joint a; the snap step is 0.10 m.

function selected(doc: Document, id = "w/d0"): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "setSnapStep", step: 0.1 });
  shell.ui({ type: "selectEntity", ref: { table: "openings", id } });
  return shell;
}
function onNorth(...rows: [opId: string, offset: number, width: number][]): Document {
  const doc = roomDoc();
  return withCommands(doc, ...rows.map(([opId, offset, width]): Command => ({ type: "addOpening", opId, wall: north(doc), kind: "window", offset, width })));
}
/** The grip at `end` of the selected opening, and the point `by` metres along its wall from it. */
function grip(shell: FakeShell, end: "a" | "b", by: number): { from: Point; to: Point } {
  const h = handles(shell.state, shell.doc()).find((x) => x.kind === "openingEnd" && x.end === end);
  const g = openingGeometry(shell.doc(), h?.kind === "openingEnd" ? h.openingId : "");
  if (!h || !g) throw new Error("no grip");
  return { from: h.at, to: { x: h.at.x + g.along.x * by, y: h.at.y + g.along.y * by } };
}
const row = (shell: FakeShell, id = "w/d0") => [shell.doc().openings[id]?.offset, shell.doc().openings[id]?.width];
const chainTexts = (shell: FakeShell): string[] =>
  (shell.scene().layers.find((l) => l.name === "annotations")?.primitives ?? []).flatMap((p) => (p.kind === "text" && p.color === COLORS.helper ? [p.text] : []));

describe("dragging an opening's end grip", () => {
  it("the far grip widens it by the step, its offset kept: one edit, one undo step (AC-02, AC-06)", () => {
    const shell = selected(onNorth(["w", 1, 1]));
    const { from, to } = grip(shell, "b", 0.37);
    shell.drag(from, to);
    expect(row(shell)).toEqual([1, 1.4]);
    expect(shell.state.undo.past).toHaveLength(1);
    shell.key("z", { ctrl: true });
    expect(row(shell)).toEqual([1, 1]);
  });

  it("the near grip moves the offset and the width together, the far end staying (AC-02)", () => {
    const shell = selected(onNorth(["w", 1, 1]));
    const { from, to } = grip(shell, "a", -0.37);
    shell.drag(from, to);
    expect(row(shell)).toEqual([0.6, 1.4]);
  });

  it("Esc mid-drag cancels: nothing sent, the drawing as it was (AC-06)", () => {
    const shell = selected(onNorth(["w", 1, 1]));
    const before = shell.doc();
    const { from, to } = grip(shell, "b", 0.5);
    shell.moveTo(from);
    shell.down(from);
    shell.moveTo(to);
    shell.key("Escape");
    shell.up(to);
    expect(shell.doc()).toBe(before);
    expect(shell.state.undo.past).toHaveLength(0);
  });

  it("past a neighbour the drag draws red, says why, and the release changes nothing (AC-05)", () => {
    const shell = selected(onNorth(["w", 1, 1], ["n", 3, 1]));
    const before = shell.doc();
    const { from, to } = grip(shell, "b", 1.5);
    shell.moveTo(from);
    shell.down(from);
    shell.moveTo(to);
    const t = shell.state.tool;
    expect(t.name === "select" && t.state.kind === "moving" && t.state.attempt.ok).toBe(false);
    expect((shell.scene().layers.find((l) => l.name === "overlays")?.primitives ?? []).some((p) => p.kind === "polygon")).toBe(true);
    shell.up(to);
    expect(shell.doc()).toBe(before);
    expect(shell.view().toast).toMatch(/overlap|window/i);
  });

  it("past a To ceiling window's limits it is refused (AC-05)", () => {
    // Under a 45° gable with 1.20 m knee walls, the east wall's window over y 1.4 to 2.6 from a 2.10 sill: widened down
    // the slope to y 0.4 its end's top would be 1.60, under the sill.
    const doc = withCommands(roomDoc(), { type: "setCeiling", shape: "gable", falls: "-y", height: 1.2, pitch: 45 });
    const east = wallBetween(doc, { x: 6, y: 0 }, { x: 6, y: 4 });
    const ay = doc.joints[doc.walls[east]?.a ?? ""]?.y ?? 0;
    const up = withCommands(doc, { type: "addOpening", opId: "w", wall: east, kind: "window", offset: ay === 0 ? 1.4 : ay - 2.6, width: 1.2, sill: 2.1, head: "ceiling" });
    const shell = selected(up);
    const before = shell.doc();
    const end = ay === 0 ? "a" : "b"; // the end at y 1.4
    const { from } = grip(shell, end, 0);
    shell.drag(from, { x: from.x, y: 0.4 });
    expect(shell.doc()).toBe(before);
    expect(shell.view().toast).toBe("The ceiling comes down below the window's sill at one end");
  });

  it("during the drag the chain shows the gaps around the new width, none left on a catch, and the width shows by the grip (AC-06)", () => {
    const shell = selected(onNorth(["w", 1, 1]));
    const { from, to } = grip(shell, "a", -0.37);
    const corner = grip(shell, "a", -0.88).to; // 0.12 m from the clear end at 0.10: caught (grips hide while dragging)
    shell.moveTo(from);
    shell.down(from);
    shell.moveTo(to);
    expect(chainTexts(shell)).toContain("1.40");
    expect(resizeLabelBox(shell.state)?.text).toBe("1.40 m");
    expect(resizeLabelBox(shell.state)?.at.y).toBeGreaterThan(4.1); // off the wall, outside, away from the chain over the room
    shell.moveTo(corner);
    expect(chainTexts(shell)).toContain("1.90");
    expect(chainTexts(shell)).not.toContain("0.00");
    shell.up(corner);
    expect(row(shell)).toEqual([0.1, 1.9]);
  });
});

describe("every kind, stacks, lofts and the body drag (AC-03, AC-07, AC-08)", () => {
  const kindAt = (kind: OpeningKind, extra: Partial<Extract<Command, { type: "addOpening" }>> = {}): Document => {
    const doc = roomDoc();
    return withCommands(doc, { type: "addOpening", opId: "w", wall: north(doc), kind, offset: 2.5, ...extra });
  };

  it.each(OPENING_KIND_IDS)("a %s widens by one step from its far grip, within its range", (kind) => {
    const shell = selected(kindAt(kind));
    const was = OPENING_KINDS[kind].width.default;
    const { from, to } = grip(shell, "b", 0.37);
    shell.drag(from, to);
    expect(row(shell)).toEqual([2.5, Math.min(OPENING_KINDS[kind].width.max, Math.round((was + 0.4) * 100) / 100)]);
  });

  it("a pocket door whose pocket would run off the wall is refused, and stays as it was", () => {
    const shell = selected(kindAt("pocket", { offset: 0.9, width: 0.8, hinge: "a" })); // its pocket runs 0.8 m back from 0.9, to the clear end
    const before = shell.doc();
    const { from, to } = grip(shell, "b", 0.37);
    shell.drag(from, to);
    expect(shell.doc()).toBe(before);
    expect(shell.view().toast).toBe("A pocket door needs 1.20 m of wall past its end");
  });

  it("a window stacked over a door resizes alone; the door keeps its width", () => {
    const tall = withCommands(roomDoc(), { type: "setCeiling", height: 3.05 });
    const wall = north(tall);
    const doc = withCommands(tall, { type: "addOpening", opId: "d", wall, kind: "swing", offset: 2, width: 0.8 },
      { type: "addOpening", opId: "w", wall, kind: "window", offset: 2, width: 0.8, sill: 2.4, head: 2.9 });
    const shell = selected(doc);
    const { from, to } = grip(shell, "b", 0.37);
    shell.drag(from, to);
    expect([row(shell), row(shell, "d/d0")]).toEqual([[2, 1.2], [2, 0.8]]);
  });

  it("on a loft's wall at the loft's level the grips show and resize it", () => {
    const doc = withCommands(loftRoomDoc(),
      { type: "addWall", opId: "k", from: { at: { x: 1.6, y: 2.6 } }, to: { at: { x: 3.4, y: 2.6 } }, base: LOFT_ROOM_LOFT },
      { type: "addOpening", opId: "w", wall: "k/w0", kind: "window", offset: 0.3, width: 0.6, sill: 0.2, head: 0.7 }); // a 0.90 m wall over the loft
    const shell = FakeShell.withDocument(doc);
    shell.ui({ type: "setSnapStep", step: 0.1 });
    shell.ui({ type: "setViewedLevel", deck: LOFT_ROOM_LOFT });
    shell.ui({ type: "selectEntity", ref: { table: "openings", id: "w/d0" } });
    const { from, to } = grip(shell, "b", 0.37);
    shell.drag(from, to);
    expect(row(shell)).toEqual([0.3, 1]);
  });

  it("a body drag moves it as before, a short opening's middle included (AC-03, AC-07)", () => {
    const shell = selected(onNorth(["w", 2, 0.3]));
    const g = openingGeometry(shell.doc(), "w/d0");
    if (!g) throw new Error("no window");
    const mid = { x: (g.start.x + g.end.x) / 2, y: (g.start.y + g.end.y) / 2 };
    shell.drag(mid, { x: mid.x + g.along.x * 0.5, y: mid.y + g.along.y * 0.5 });
    expect(row(shell)).toEqual([2.5, 0.3]);
  });
});
