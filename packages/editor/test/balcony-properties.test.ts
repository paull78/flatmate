import { describe, expect, it } from "vitest";
import { roofWindowView, type Document } from "@fm/domain";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";

// A roof window's Type row (balconywin AC-07): Type (Plain | Balcony) above Preset; switching is one setRoofWindow that
// keeps the size, and one undo step; Preset lists the presets of the window's type, Custom when none matches.
// kit's shed falls −y at 30°: a 2.52 m window is 2.18 m of plan, inside roomDoc's −0.1…4.1 box at y 2.

const SKY = "sky/r0";
const shed = (w: number, l: number, type?: "balcony"): Document =>
  withCommands(roomDoc(), { type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 }, { type: "addRoofWindow", opId: "sky", at: { x: 2, y: 2 }, w, l, ...(type ? { windowType: type } : {}) });
function selected(doc: Document): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "selectEntity", ref: { table: "roofWindows", id: SKY } });
  return shell;
}
const fields = (shell: FakeShell) => {
  const p = shell.view().properties;
  return p.kind === "roofWindow" ? p.fields : [];
};
const field = (shell: FakeShell, id: string) => fields(shell).find((f) => f.id === id);
const win = (shell: FakeShell) => {
  const v = roofWindowView(shell.doc(), SKY);
  return v ? { w: v.w, l: v.l, type: v.type ?? "plain" } : null;
};

describe("the Type row", () => {
  it("shows Plain for a plain window and Balcony for a balcony one, above Preset", () => {
    const plain = selected(shed(0.78, 1.18));
    expect(field(plain, "type")?.value).toBe("plain");
    expect(field(plain, "type")?.options).toEqual([{ value: "plain", label: "Plain" }, { value: "balcony", label: "Balcony" }]);
    expect(fields(plain).map((f) => f.id).slice(0, 2)).toEqual(["type", "preset"]);
    expect(field(selected(shed(0.94, 2.52, "balcony")), "type")?.value).toBe("balcony");
  });

  it("switching Type keeps w and l, is one setRoofWindow, and one undo restores it", () => {
    const shell = selected(shed(0.78, 1.18));
    shell.ui({ type: "setField", fieldId: "type", value: "balcony" });
    expect(win(shell)).toEqual({ w: 0.78, l: 1.18, type: "balcony" });
    expect(shell.state.undo.past).toHaveLength(1);
    shell.key("z", { meta: true });
    expect(win(shell)).toEqual({ w: 0.78, l: 1.18, type: "plain" });
  });

  it("an unknown type changes nothing", () => {
    const shell = selected(shed(0.78, 1.18));
    shell.ui({ type: "setField", fieldId: "type", value: "skylight" });
    expect(win(shell)?.type).toBe("plain");
    expect(shell.state.undo.past).toHaveLength(0);
  });
});

describe("Preset by type", () => {
  it("a balcony window of 0.94 × 2.52 shows Preset Large from the balcony presets; switched to Plain it shows Custom", () => {
    const shell = selected(shed(0.94, 2.52, "balcony"));
    expect(field(shell, "preset")?.value).toBe("balconyLarge");
    expect(field(shell, "preset")?.options?.map((o) => o.label)).toEqual(["Medium", "Large", "Wide", "Custom"]);
    shell.ui({ type: "setField", fieldId: "type", value: "plain" });
    expect(field(shell, "preset")?.value).toBe("custom");
    expect(field(shell, "preset")?.options?.map((o) => o.value)).not.toContain("balconyLarge");
  });

  it("a balcony preset picked on a balcony window resizes it and keeps it Balcony", () => {
    const shell = selected(shed(0.94, 2.52, "balcony"));
    shell.ui({ type: "setField", fieldId: "preset", value: "balconyMedium" });
    expect(win(shell)).toEqual({ w: 0.78, l: 2.52, type: "balcony" });
  });
});
