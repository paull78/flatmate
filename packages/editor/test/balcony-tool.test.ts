import { describe, expect, it } from "vitest";
import { roofWindowView, type Document } from "@fm/domain";
import { roomDoc } from "./builders";
import { FakeShell } from "./fake-shell";
import { handles } from "../src/view/handles";
import { gable, shed } from "./kit";

// The Opening tool's Balcony roof window (balconywin AC-06): offered after "Roof window" in the Windows group under a
// shed or gable only; armed, a 0.94 × 2.52 balcony window follows the pointer, and the click places exactly the ghost.
// kit's shed falls −y at 30°, so 2.52 m along the slope is 2.18 m of plan; roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

const armed = (doc: Document): FakeShell => {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "pickOpeningKind", kind: "balconyRoofWindow" });
  return shell;
};
const preview = (shell: FakeShell) => {
  const t = shell.state.tool;
  return t.name === "opening" ? t.state.roofWindow : null;
};
const only = (shell: FakeShell) => {
  const id = Object.keys(shell.doc().roofWindows)[0] ?? "";
  return { id, view: roofWindowView(shell.doc(), id) };
};

describe("the Balcony roof window in the picker", () => {
  it("is offered after Roof window under a gable and a shed, and not under a flat roof", () => {
    for (const doc of [shed(), gable()]) {
      const kinds = FakeShell.withDocument(doc).view().openingKinds;
      const at = kinds.findIndex((k) => k.kind === "roofWindow");
      expect(kinds[at + 1]).toEqual({ kind: "balconyRoofWindow", label: "Balcony roof window", group: "Windows" });
    }
    expect(FakeShell.withDocument(roomDoc()).view().openingKinds.map((k) => k.kind)).not.toContain("balconyRoofWindow");
  });

  it("armed under a flat roof falls back to the default kind; the hint says over the roof under a shed", () => {
    expect(armed(roomDoc()).view().openingKind).toBe("swing");
    expect(armed(shed()).view().commandBar.prompt).toBe("Click over the roof to place");
  });
});

describe("armed", () => {
  it("the ghost equals the click: a 0.94 × 2.52 balcony window at the pointer", () => {
    const shell = armed(shed());
    shell.moveTo({ x: 2, y: 2 });
    const ghost = preview(shell);
    expect(ghost).toMatchObject({ ok: true, view: { at: { x: 2, y: 2 }, w: 0.94, l: 2.52, type: "balcony" } });
    shell.click({ x: 2, y: 2 });
    const placed = only(shell);
    const shape = (v: typeof placed.view) => (v ? { at: v.at, w: v.w, l: v.l, type: v.type, rect: v.rect, corners: v.corners } : null);
    expect(shape(placed.view)).toEqual(shape(ghost?.view ?? null)); // the stored row adds its slope (falls), as every one does
    expect(shell.doc().roofWindows[placed.id]?.type).toBe("balcony");
    expect(shell.state.selection).toEqual([{ table: "roofWindows", id: placed.id }]);
    expect(shell.state.openingKind).toBe("balconyRoofWindow");
  });

  it("a refused place is red, toasts I28's line, and adds nothing", () => {
    const shell = armed(shed());
    shell.moveTo({ x: 2, y: 3.5 }); // 2.18 m of plan from y 3.5 reaches past the box's 4.1
    expect(preview(shell)?.ok).toBe(false);
    shell.click({ x: 2, y: 3.5 });
    expect(shell.view().toast).toBe("A roof window lies inside the walls' box");
    expect(shell.doc().roofWindows).toEqual({});
  });
});

describe("a placed balcony window", () => {
  function placed(): FakeShell {
    const shell = armed(shed());
    shell.click({ x: 2, y: 2 });
    shell.ui({ type: "pickTool", tool: "select" });
    shell.ui({ type: "setSnapStep", step: 0.05 });
    shell.ui({ type: "selectEntity", ref: { table: "roofWindows", id: only(shell).id } });
    return shell;
  }

  it("stays Balcony when dragged, nudged and resized by a grip", () => {
    const shell = placed();
    const type = () => shell.doc().roofWindows[only(shell).id]?.type;
    shell.moveTo({ x: 2, y: 2 });
    shell.down({ x: 2, y: 2 });
    shell.moveTo({ x: 2.5, y: 2 });
    shell.up({ x: 2.5, y: 2 });
    expect(only(shell).view?.at.x).toBe(2.5);
    expect(type()).toBe("balcony");
    shell.key("ArrowLeft");
    shell.host.advance(400);
    shell.fireTimer("nudge");
    expect(only(shell).view?.at.x).toBe(2.49);
    expect(type()).toBe("balcony");
    const right = handles(shell.state, shell.doc()).find((h) => h.kind === "roofWindowSide" && h.side === "right");
    if (!right) throw new Error("no right grip");
    shell.moveTo(right.at);
    shell.down(right.at);
    shell.moveTo({ x: right.at.x + 0.2, y: right.at.y });
    shell.up({ x: right.at.x + 0.2, y: right.at.y });
    expect(only(shell).view?.w).toBeGreaterThan(0.94);
    expect(type()).toBe("balcony");
  });
});
