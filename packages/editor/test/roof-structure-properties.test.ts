import { describe, expect, it } from "vitest";
import { CEILING_ID, STRUCTURE_DEFAULTS, type Document } from "@fm/domain";
import type { Field } from "../src/view/view-model-types";
import { roomDoc } from "./builders";
import { FakeShell } from "./fake-shell";
import { gable } from "./kit";
import { setField } from "./scene-readers";

// The Roof section's Structure rows (rafters.02, .03; AC-01, AC-06): a Structure switch, off by default; on, Purlins,
// Spacing, Colour and each member kind's width and depth, each change one setRoofStructure and one undo step.

const fields = (shell: FakeShell): Field[] => shell.view().ceiling ?? [];
const byId = (shell: FakeShell, id: string): Field | undefined => fields(shell).find((f) => f.id === id);
const structureOf = (shell: FakeShell) => shell.doc().ceilings[CEILING_ID]?.structure;
function idle(doc: Document): FakeShell {
  const shell = FakeShell.withDocument(doc);
  shell.key("Escape"); // nothing selected: the Ceiling section shows
  return shell;
}

describe("the Roof section's Structure rows", () => {
  it("under a gable a Structure switch shows, off; no other Structure row (AC-01)", () => {
    const shell = idle(gable());
    expect(byId(shell, "structure.on")).toMatchObject({ value: "false", toggle: true, readOnly: false, section: "Roof" });
    expect(fields(shell).filter((f) => f.id.startsWith("structure.")).map((f) => f.id)).toEqual(["structure.on"]);
  });

  it("on stores the defaults and shows the rows; off clears them; one undo step each (AC-01)", () => {
    const shell = idle(gable());
    setField(shell, "structure.on", "true");
    expect(structureOf(shell)).toEqual(STRUCTURE_DEFAULTS);
    expect(fields(shell).filter((f) => f.id.startsWith("structure.")).map((f) => [f.id, f.label, f.value])).toEqual([
      ["structure.on", "Structure", "true"], ["structure.purlins", "Purlins", "1"], ["structure.spacing", "Spacing", "0.60"], ["structure.colour", "Colour", "wood"],
      ["structure.rafter.w", "Rafter width", "0.06"], ["structure.rafter.d", "Rafter depth", "0.18"],
      ["structure.purlin.w", "Purlin width", "0.12"], ["structure.purlin.d", "Purlin depth", "0.24"],
      ["structure.ridge.w", "Ridge width", "0.12"], ["structure.ridge.d", "Ridge depth", "0.24"],
    ]);
    setField(shell, "structure.on", "false");
    expect(structureOf(shell)).toBeUndefined();
    shell.key("z", { ctrl: true });
    expect(structureOf(shell)).toEqual(STRUCTURE_DEFAULTS);
    shell.key("z", { ctrl: true });
    expect(structureOf(shell)).toBeUndefined();
  });

  it("Purlins, Spacing, Colour and each size change the structure (AC-06)", () => {
    const shell = idle(gable());
    setField(shell, "structure.on", "true");
    setField(shell, "structure.purlins", "3");
    setField(shell, "structure.spacing", "0.9");
    setField(shell, "structure.colour", "dark");
    setField(shell, "structure.ridge.d", "0.3");
    expect(structureOf(shell)).toEqual({ ...STRUCTURE_DEFAULTS, purlins: 3, spacing: 0.9, colour: "dark", ridgeDepth: 0.3 });
    expect(shell.state.undo.past).toHaveLength(5);
  });

  it("a value out of range toasts the reason and changes nothing", () => {
    const shell = idle(gable());
    setField(shell, "structure.on", "true");
    const before = shell.doc();
    setField(shell, "structure.spacing", "2");
    expect(shell.view().toast).toBe("Rafter spacing must be between 0.30 and 1.20 m");
    expect(shell.doc()).toBe(before);
  });

  it("under a flat ceiling no Structure row shows", () => {
    expect(byId(idle(roomDoc()), "structure.on")).toBeUndefined();
  });
});
