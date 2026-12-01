import { describe, expect, it } from "vitest";
import { execute, roofWindowView, unwrap, type Command, type Document } from "@fm/domain";
import { roomDoc } from "./builders";
import { FakeShell } from "./fake-shell";

// A roof window's Properties (roofwin.09, AC-04): Width and Length (along its slope), the matching preset or Custom,
// its centre read only; a preset resizes it about its centre; each typed value is one setRoofWindow and one undo step;
// Delete removes it. roomDoc's outer box is −0.1…6.1 × −0.1…4.1.

const run = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const SKY = "sky/r0";
const shed = (w = 0.78, l = 1.18): Document =>
  run(roomDoc(), { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 }, { type: "addRoofWindow", opId: "sky", at: { x: 2, y: 2 }, w, l });
function selected(doc: Document): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "selectEntity", ref: { table: "roofWindows", id: SKY } });
  return shell;
}
const fields = (shell: FakeShell) => {
  const p = shell.view().properties;
  return p.kind === "roofWindow" ? p.fields : [];
};
const value = (shell: FakeShell, id: string): string | undefined => fields(shell).find((f) => f.id === id)?.value;
const win = (shell: FakeShell) => {
  const v = roofWindowView(shell.doc(), SKY);
  return v ? { at: v.at, w: v.w, l: v.l } : null;
};

describe("a roof window's Properties", () => {
  it("shows Width, Length, the preset and the centre, read only", () => {
    const shell = selected(shed());
    expect(value(shell, "width")).toBe("0.78");
    expect(value(shell, "length")).toBe("1.18");
    expect(value(shell, "preset")).toBe("large");
    const centre = fields(shell).find((f) => f.id === "centre");
    expect(centre?.readOnly).toBe(true);
    expect(centre?.value).toBe("2.00, 2.00");
  });

  it("a size no preset has reads Custom", () => {
    expect(value(selected(shed(0.8, 1.18)), "preset")).toBe("custom");
  });

  it("picking Wide resizes it about its centre to 1.14 × 1.18", () => {
    const shell = selected(shed());
    shell.ui({ type: "setField", fieldId: "preset", value: "wide" });
    expect(win(shell)).toEqual({ at: { x: 2, y: 2 }, w: 1.14, l: 1.18 });
    expect(shell.state.undo.past).toHaveLength(1);
  });

  it("a typed Width or Length is one setRoofWindow about its centre, one undo step each", () => {
    const shell = selected(shed());
    shell.ui({ type: "setField", fieldId: "width", value: "0.9" });
    shell.ui({ type: "setField", fieldId: "length", value: "1.4" });
    expect(win(shell)).toEqual({ at: { x: 2, y: 2 }, w: 0.9, l: 1.4 });
    expect(shell.state.undo.past).toHaveLength(2);
    shell.ui({ type: "undo" });
    expect(win(shell)?.l).toBe(1.18);
  });

  it("a Width over 2.00 is refused with the sizes line and changes nothing", () => {
    const shell = selected(shed());
    shell.ui({ type: "setField", fieldId: "width", value: "2.1" });
    expect(win(shell)?.w).toBe(0.78);
    expect(shell.view().toast).toBe("A roof window is 0.30 to 2.00 m across and 0.30 to 2.50 m along its slope");
  });

  it("a Width that would leave the box is refused with the box line", () => {
    const edge = selected(run(shed(), { type: "setRoofWindow", id: SKY, at: { x: 0.3, y: 2 } }));
    edge.ui({ type: "setField", fieldId: "width", value: "1" }); // 0.30 ± 0.50: past the box's −0.10
    expect(edge.view().toast).toBe("A roof window lies inside the walls' box");
    expect(win(edge)?.w).toBe(0.78);
  });

  it("Delete removes it; undo brings it back", () => {
    const shell = selected(shed());
    shell.key("Delete");
    expect(win(shell)).toBeNull();
    shell.ui({ type: "undo" });
    expect(win(shell)).toEqual({ at: { x: 2, y: 2 }, w: 0.78, l: 1.18 });
  });
});
