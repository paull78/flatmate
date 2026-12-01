import { describe, expect, it } from "vitest";
import { execute, unwrap, type Command, type Document } from "@fm/domain";
import { roofWindowReason } from "../src/tools/roof-window-tool";
import type { LayerName, Primitive } from "../src/view/scene-types";
import { roomDoc, wallBetween } from "./builders";
import { FakeShell } from "./fake-shell";

// Placing a roof window with the Opening tool (roofwin.02, .17, AC-01): "Roof window" is a choice in the picker's
// Windows group under a shed or a gable only; armed, a Large window follows the pointer over the roof, red with the
// reason where it would be refused; a click adds { at, w: 0.78, l: 1.18 } and selects it, and the choice stays armed.
// roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

const run = (doc: Document, cmd: Command): Document => unwrap(execute(doc, cmd)).doc;
const shed = (): Document => run(roomDoc(), { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 });
const gable = (): Document => run(roomDoc(), { type: "setCeiling", shape: "gable", pitch: 35, falls: "-y", height: 2.3 });
const layer = (shell: FakeShell, name: LayerName): readonly Primitive[] => shell.scene().layers.find((l) => l.name === name)?.primitives ?? [];
const armed = (doc: Document): FakeShell => {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "pickOpeningKind", kind: "roofWindow" });
  return shell;
};
const preview = (shell: FakeShell) => {
  const t = shell.state.tool;
  return t.name === "opening" ? t.state.roofWindow : null;
};

describe("the picker", () => {
  it("offers Roof window in the Windows group under a shed and a gable, not under a flat ceiling", () => {
    for (const doc of [shed(), gable()]) {
      expect(FakeShell.withDocument(doc).view().openingKinds).toContainEqual({ kind: "roofWindow", label: "Roof window", group: "Windows" });
    }
    expect(FakeShell.withDocument(roomDoc()).view().openingKinds.map((k) => k.kind)).not.toContain("roofWindow");
  });

  it("a selected wall window's Kind dropdown does not offer Roof window", () => {
    const doc = shed();
    const shell = FakeShell.withDocument(run(doc, { type: "addOpening", opId: "d", wall: wallBetween(doc, { x: 0, y: 0 }, { x: 6, y: 0 }), kind: "window", offset: 2.6 }));
    shell.click({ x: 3, y: 0 });
    const props = shell.view().properties;
    const field = props.kind === "opening" ? props.fields.find((f) => f.id === "kind") : undefined;
    expect(field?.options?.map((o) => o.value)).toContain("window");
    expect(field?.options?.map((o) => o.value)).not.toContain("roofWindow");
  });
});

describe("armed", () => {
  it("the preview is a Large window centred on the pointer over the roof", () => {
    const shell = armed(shed());
    shell.moveTo({ x: 2, y: 2 });
    expect(preview(shell)).toMatchObject({ ok: true, view: { at: { x: 2, y: 2 }, w: 0.78, l: 1.18 } });
    expect(layer(shell, "overlays").length).toBeGreaterThan(0);
  });

  it("off the roof there is no preview, and walls are not hovered", () => {
    const shell = armed(shed());
    shell.moveTo({ x: 8, y: 2 });
    expect(preview(shell)).toBeNull();
    shell.moveTo({ x: 0, y: 2 }); // on the left wall
    expect(shell.state.hover).toBeNull();
    expect(shell.state.tool.name === "opening" ? shell.state.tool.state.preview : "no tool").toBeNull();
  });

  it("a click adds { at, w: 0.78, l: 1.18 } and selects it; the choice stays armed", () => {
    const shell = armed(shed());
    shell.click({ x: 2, y: 2 });
    const rows = Object.values(shell.doc().roofWindows);
    expect(rows).toEqual([expect.objectContaining({ at: { x: 2, y: 2 }, w: 0.78, l: 1.18 })]);
    expect(shell.state.selection).toEqual([{ table: "roofWindows", id: rows[0]?.id }]);
    expect(shell.state.tool.name).toBe("opening");
    expect(shell.state.openingKind).toBe("roofWindow");
  });

  it("over the overhang, across the ridge, over another window: red with the reason, and a click adds nothing", () => {
    const cases: [Document, { x: number; y: number }, string][] = [
      [shed(), { x: 2, y: -0.2 }, "A roof window lies inside the walls' box"],
      [gable(), { x: 2, y: 2 }, "A roof window lies within one slope"],
      [run(shed(), { type: "addRoofWindow", opId: "w", at: { x: 2, y: 2 }, w: 0.78, l: 1.18 }), { x: 2.3, y: 2 }, "Two roof windows overlap"],
    ];
    for (const [doc, at, reason] of cases) {
      const shell = armed(doc);
      shell.moveTo(at);
      const p = preview(shell);
      expect(p?.ok, reason).toBe(false);
      expect(p ? roofWindowReason(shell.state, p) : null).toBe(reason);
      const before = shell.doc().roofWindows;
      shell.click(at);
      expect(shell.doc().roofWindows).toEqual(before);
    }
  });

  it("the roof turned flat while it is armed falls back to the default kind", () => {
    const shell = armed(shed());
    shell.command({ type: "setCeiling", shape: "flat" });
    expect(shell.view().openingKind).toBe("swing");
    shell.moveTo({ x: 2, y: 2 });
    expect(preview(shell)).toBeNull();
  });

  it("the hint says where it goes: over the roof", () => {
    const shell = armed(shed());
    expect(shell.view().commandBar.prompt).toBe("Click over the roof to place");
    shell.ui({ type: "pickOpeningKind", kind: "window" });
    expect(shell.view().commandBar.prompt).toBe("Click on a wall to place");
  });

  it("Escape returns to Select", () => {
    const shell = armed(shed());
    shell.key("Escape");
    expect(shell.state.tool.name).toBe("select");
  });
});
