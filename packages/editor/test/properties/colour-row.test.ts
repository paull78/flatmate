import { describe, expect, it } from "vitest";
import type { Document } from "@fm/domain";
import { COLOUR_TOO_CLOSE, PIECE_SWATCHES } from "../../src/colours";
import { STYLE_3D } from "../../src/view3d/style";
import type { Field } from "../../src/view/view-model-types";
import { labelledDoc, withCommands } from "../builders";
import { FakeShell } from "../fake-shell";

// The Colour row (spec: colours, AC-06, AC-07, AC-02; colours.06): a summary row with a swatch and "Default", a swatch's
// name or "Custom #rrggbb", opening to its material's swatches with Default, and Custom (the picker and the hex).

const NAVY = PIECE_SWATCHES.fabric.find((s) => s.name === "Navy")?.colour ?? "";

function shellWith(kind: string): FakeShell {
  const doc: Document = labelledDoc();
  const state = Object.keys(doc.states)[0] ?? "";
  const placed = withCommands(doc, { type: "placeObject", opId: "n", state, object: { kind }, at: { x: 1.5, y: 3.6 }, deck: null });
  const shell = FakeShell.withDocument(placed);
  shell.state = { ...shell.state, selection: [{ table: "placements", id: "n/p0" }] };
  return shell;
}
const fieldsOf = (shell: FakeShell): Field[] => {
  const p = shell.view().properties;
  return "fields" in p ? p.fields : [];
};
const row = (shell: FakeShell): Field | undefined => fieldsOf(shell).find((f) => f.id === "row:colour");
const options = (shell: FakeShell): string[] => fieldsOf(shell).find((f) => f.id === "colour")?.options?.map((o) => o.label) ?? [];
const colourOf = (shell: FakeShell): string | undefined => shell.doc().objects["n/o0"]?.colour;

describe("the Colour row (AC-06)", () => {
  it("a sofa's Colour row reads Default, opens to the fabric swatches then Custom and Default", () => {
    const shell = shellWith("sofa");
    expect(row(shell)?.value).toBe("Default");
    expect(row(shell)?.finish).toEqual({ colour: STYLE_3D.slots.fabric.top, motif: "plain", open: false });
    expect(fieldsOf(shell).filter((f) => f.inFinish === "row:colour").map((f) => f.id)).toEqual(["colour", "colourHex"]);
    shell.ui({ type: "toggleFinish", id: "row:colour" });
    expect(row(shell)?.finish?.open).toBe(true);
    expect(options(shell)).toEqual(["Default", ...PIECE_SWATCHES.fabric.map((s) => s.name)]);
    expect(fieldsOf(shell).find((f) => f.id === "colourHex")).toMatchObject({ label: "Custom", colour: true });
  });

  it("a table offers the wood swatches", () => {
    expect(options(shellWith("coffeeTable"))).toEqual(["Default", ...PIECE_SWATCHES.wood.map((s) => s.name)]);
  });

  it("picking Navy reads \"Navy\"; typing #123456 reads \"Custom #123456\"; Default clears it", () => {
    const shell = shellWith("sofa");
    shell.ui({ type: "setField", fieldId: "colour", value: NAVY });
    expect(colourOf(shell)).toBe(NAVY);
    expect(row(shell)?.value).toBe("Navy");
    expect(row(shell)?.finish?.colour).toBe(NAVY);
    shell.ui({ type: "setField", fieldId: "colourHex", value: "#123456" });
    expect(row(shell)?.value).toBe("Custom #123456");
    expect(options(shell).at(-1)).toBe("Custom #123456");
    shell.ui({ type: "setField", fieldId: "colour", value: "default" });
    expect(colourOf(shell)).toBeUndefined();
    expect(row(shell)?.value).toBe("Default");
  });

  it("typing the selection blue toasts the refusal and keeps the colour", () => {
    const shell = shellWith("sofa");
    shell.ui({ type: "setField", fieldId: "colour", value: NAVY });
    shell.ui({ type: "setField", fieldId: "colourHex", value: STYLE_3D.selected.top });
    expect(shell.view().toast).toBe(COLOUR_TOO_CLOSE);
    expect(colourOf(shell)).toBe(NAVY);
  });

  it("a basin, a plant and a pendant show no Colour row", () => {
    for (const kind of ["washbasin", "plant", "globePendant"]) expect(row(shellWith(kind)), kind).toBeUndefined();
  });
});
