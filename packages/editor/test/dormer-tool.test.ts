import { describe, expect, it } from "vitest";
import { execute, unwrap, type Command, type Document } from "@fm/domain";
import { dormerReason } from "../src/tools/dormer-tool";
import { roomDoc, wallBetween } from "./builders";
import { FakeShell } from "./fake-shell";
import { shellLayer } from "./scene-readers";
import { shed } from "./kit";

// Placing a dormer with the Opening tool (dormers.09, .10, AC-10): "Dormer" is a choice in the picker's Windows group
// after the roof windows, under a shed or a gable only; armed, the default dormer (1.60 m, its front at 2.20 or 0.30
// above the eave, 5°) follows the pointer, its front on the eave of the slope under it and centred on it along that
// eave, red with the clause's line where it would be refused; a click adds exactly the ghost and selects it.
// The shed falls toward −y, 2.50 at its eave, so the default front is 2.80; roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

const run = (doc: Document, cmd: Command): Document => unwrap(execute(doc, cmd)).doc;
const armed = (doc: Document): FakeShell => {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "pickOpeningKind", kind: "dormer" });
  return shell;
};
const ghost = (shell: FakeShell) => {
  const t = shell.state.tool;
  return t.name === "opening" ? t.state.dormer : null;
};
const lowerWall = (doc: Document): string => wallBetween(doc, { x: 0, y: 0 }, { x: 6, y: 0 });

describe("the picker", () => {
  it("offers Dormer after the roof windows in the Windows group under a shed, not under a flat ceiling", () => {
    const kinds = FakeShell.withDocument(shed()).view().openingKinds;
    expect(kinds).toContainEqual({ kind: "dormer", label: "Dormer", group: "Windows" });
    const ids = kinds.map((k) => k.kind);
    expect(ids.indexOf("dormer")).toBe(ids.indexOf("balconyRoofWindow") + 1);
    expect(FakeShell.withDocument(roomDoc()).view().openingKinds.map((k) => k.kind)).not.toContain("dormer");
  });
});

describe("armed", () => {
  it("over the slope the ghost's front lies on the eave, centred on the pointer along it", () => {
    const shell = armed(shed());
    shell.moveTo({ x: 3, y: 1 });
    expect(ghost(shell)).toMatchObject({ ok: true, view: { falls: "-y", at: 3, w: 1.6, height: 2.8, pitch: 5, front: [{ x: 2.2, y: -0.1 }, { x: 3.8, y: -0.1 }] } });
    expect(shellLayer(shell, "overlays").length).toBeGreaterThan(0);
  });

  it("near the box's end the front stays on the eave", () => {
    const shell = armed(shed());
    shell.moveTo({ x: 0.1, y: 1 });
    expect(ghost(shell)?.view.at).toBeCloseTo(0.7, 9); // −0.1 + 0.80
  });

  it("off the roof there is no ghost", () => {
    const shell = armed(shed());
    shell.moveTo({ x: 8, y: 2 });
    expect(ghost(shell)).toBeNull();
  });

  it("a click adds exactly the ghost and selects it; the choice stays armed", () => {
    const shell = armed(shed());
    shell.click({ x: 3, y: 1 });
    const rows = Object.values(shell.doc().dormers);
    expect(rows).toEqual([expect.objectContaining({ falls: "-y", at: 3, w: 1.6, height: 2.8, pitch: 5 })]);
    expect(shell.state.selection).toEqual([{ table: "dormers", id: rows[0]?.id }]);
    expect(shell.state.openingKind).toBe("dormer");
  });

  it("over an eave whose wall is a half wall: red with the clause's line, and a click adds nothing (AC-10)", () => {
    const doc = shed();
    const shell = armed(run(doc, { type: "setWallTop", wallId: lowerWall(doc), top: 1.2 }));
    shell.moveTo({ x: 3, y: 1 });
    const g = ghost(shell);
    expect(g?.ok).toBe(false);
    expect(g ? dormerReason(shell.state, g) : null).toBe("A dormer stands on outside walls to the ceiling");
    shell.click({ x: 3, y: 1 });
    expect(shell.doc().dormers).toEqual({});
  });

  it("the roof turned flat while it is armed falls back to the default kind", () => {
    const shell = armed(shed());
    shell.command({ type: "setCeiling", shape: "flat" });
    expect(shell.view().openingKind).toBe("swing");
    shell.moveTo({ x: 3, y: 1 });
    expect(ghost(shell)).toBeNull();
  });

  it("the hint reads: Click over a slope to place", () => {
    expect(armed(shed()).view().commandBar.prompt).toBe("Click over a slope to place");
  });
});
