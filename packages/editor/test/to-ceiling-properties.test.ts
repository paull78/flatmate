import { describe, expect, it } from "vitest";
import { TO_CEILING_DRESSING, TO_CEILING_FULL_WALL, openingOutline, outlineTops, type Command, type Document } from "@fm/domain";
import type { Field } from "../src/view/view-model-types";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { fields, setField } from "./scene-readers";
import { east, gable } from "./kit";

// A fixed window's To ceiling switch in Properties (AC-01, AC-02, AC-04 to AC-06; gablewin.03, .06, .11, .16): after
// Height; on, Height reads "To ceiling" and can't be typed, the sill stays editable; disabled with its reason on a half
// wall and while the window has a dressing, which is locked while it is on. The window sits on the east wall
// (6, 0) → (6, 4) from y 1.4 to 2.6; under gable() that wall is a gable end, the ridge at y 2.

const ID = "w/d0";
function selected(doc: Document, extra: Partial<Extract<Command, { type: "addOpening" }>> = {}): FakeShell {
  const shell = FakeShell.withDocument(withCommands(doc, { type: "addOpening", opId: "w", wall: east(doc), kind: "window", offset: 1.4, width: 1.2, ...extra }));
  shell.click({ x: 6, y: 2 });
  return shell;
}
const fieldOf = (shell: FakeShell, id: string): Field | undefined => fields(shell.view()).find((f) => f.id === id);
/** The field after `id`: where a reason hint sits. */
const after = (shell: FakeShell, id: string): Field | undefined => {
  const fs = fields(shell.view());
  return fs[fs.findIndex((f) => f.id === id) + 1];
};
const row = (shell: FakeShell) => shell.doc().openings[ID];

describe("a window To ceiling in Properties", () => {
  it("switching it on a gable end makes Height read To ceiling, read-only, and the sill stays editable (AC-01)", () => {
    const shell = selected(gable());
    expect(fieldOf(shell, "toCeiling")).toMatchObject({ value: "false", toggle: true, readOnly: false });
    setField(shell, "toCeiling", "true");
    expect(row(shell)?.head).toBe("ceiling");
    expect(fieldOf(shell, "height")).toMatchObject({ value: "To ceiling", readOnly: true });
    expect(fieldOf(shell, "sill")?.readOnly).toBe(false);
    expect(fieldOf(shell, "toCeiling")?.value).toBe("true");
    expect(openingOutline(shell.doc(), ID)).toHaveLength(5); // the apex a vertex
  });

  it("a sill edit keeps it To ceiling", () => {
    const shell = selected(gable());
    setField(shell, "toCeiling", "true");
    setField(shell, "sill", "1.2");
    expect([row(shell)?.sill, row(shell)?.head]).toEqual([1.2, "ceiling"]);
  });

  it("switching it off gives the lowest top over the span as its head, the sill kept (AC-01)", () => {
    const shell = selected(gable());
    setField(shell, "toCeiling", "true");
    const lowest = outlineTops(openingOutline(shell.doc(), ID) ?? []).lowest;
    setField(shell, "toCeiling", "false");
    expect([row(shell)?.sill, row(shell)?.head]).toEqual([0.9, lowest]);
  });

  it("on and off are one undo step each", () => {
    const shell = selected(gable());
    setField(shell, "toCeiling", "true");
    setField(shell, "toCeiling", "false");
    shell.key("z", { ctrl: true });
    expect(row(shell)?.head).toBe("ceiling");
    shell.key("z", { ctrl: true });
    expect(row(shell)?.head).toBe(2.1);
  });

  it("off on a window already off changes nothing", () => {
    const shell = selected(gable());
    const before = shell.doc();
    setField(shell, "toCeiling", "false");
    expect(shell.doc()).toEqual(before);
  });

  it("on a half wall the switch is disabled with the reason, and setting it leaves the drawing as it was (AC-05)", () => {
    const doc = roomDoc();
    const shell = selected(withCommands(doc, { type: "setWallTop", wallId: east(doc), top: 2.4 }));
    expect(fieldOf(shell, "toCeiling")?.readOnly).toBe(true);
    expect(after(shell, "toCeiling")).toMatchObject({ id: "toCeiling.reason", value: TO_CEILING_FULL_WALL, hint: true });
    const before = shell.doc();
    setField(shell, "toCeiling", "true");
    expect(shell.doc()).toBe(before);
  });

  it("under a flat ceiling it is level 0.10 m under it, and a gable set afterwards reshapes it (AC-02)", () => {
    const shell = selected(roomDoc());
    setField(shell, "toCeiling", "true");
    expect(outlineTops(openingOutline(shell.doc(), ID) ?? [])).toEqual({ lowest: 2.4, highest: 2.4 });
    shell.key("Escape");
    setField(shell, "ceiling.preset", "tinyGable");
    expect(openingOutline(shell.doc(), ID)?.length ?? 0).toBeGreaterThan(4);
  });

  it("a lower eave that breaks it toasts I12's sentence and changes nothing (AC-04)", () => {
    const shell = selected(gable(), { sill: 3, head: "ceiling" });
    shell.key("Escape");
    const before = shell.doc();
    setField(shell, "ceiling.height", "1");
    expect(shell.view().toast).toBe("The ceiling comes down below the window's sill at one end");
    expect(shell.doc()).toBe(before);
  });
});

describe("To ceiling and a window's dressing (AC-06)", () => {
  it("while To ceiling the sheer and the shutter box are locked with the reason", () => {
    const shell = selected(gable());
    setField(shell, "toCeiling", "true");
    expect(fieldOf(shell, "sheer")?.readOnly).toBe(true);
    expect(fieldOf(shell, "shutterBox")).toMatchObject({ readOnly: true, toggle: true });
    expect(after(shell, "shutterBox")).toMatchObject({ id: "dressing.reason", value: TO_CEILING_DRESSING, hint: true });
    const before = shell.doc();
    setField(shell, "shutterBox", "true");
    expect(shell.doc()).toBe(before);
  });

  it("with a shutter box the switch is disabled with the reason, and setting it changes nothing", () => {
    const shell = selected(gable(), { shutterBox: true });
    expect(fieldOf(shell, "toCeiling")?.readOnly).toBe(true);
    expect(after(shell, "toCeiling")).toMatchObject({ id: "toCeiling.reason", value: TO_CEILING_DRESSING, hint: true });
    const before = shell.doc();
    setField(shell, "toCeiling", "true");
    expect(shell.doc()).toBe(before);
  });
});
