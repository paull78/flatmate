import { describe, expect, it } from "vitest";
import type { Document } from "@fm/domain";
import { objectFields } from "../src/properties/object";
import { PALETTE } from "../src/view/palette";
import type { Field } from "../src/view/view-model-types";
import { clearRoomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";

// A stair from below in the palette and in Properties (spec: atticstair, AC-01, AC-02 through the UI; atticstair.06):
// a card in Stairs; its size, then a Guards group: Left, Right and End switches, Kind (Railing, Glass) and Height. The
// piece has no Kind row of its own: it switches with no other kind, and the Guards' Kind is the one to change.

const placed = (): Document => withCommands(clearRoomDoc(6, 4, "r"), { type: "placeObject", opId: "sb", state: "s0", object: { kind: "stairFromBelow" }, at: { x: 2, y: 3.5 }, deck: null });
const fields = (doc: Document): Field[] => { const p = objectFields(doc, "sb/p0"); return p.kind === "object" ? p.fields : []; };
const guards = (doc: Document): [string, string][] => fields(doc).filter((f) => f.section === "Guards").map((f) => [f.label, f.value]);
const selected = (): FakeShell => {
  const shell = FakeShell.withDocument(placed());
  shell.state = { ...shell.state, selection: [{ table: "placements", id: "sb/p0" }] };
  return shell;
};

describe("the palette", () => {
  it("the Stairs group lists Stair from below, 0.90 × 2.60 m", () => {
    const card = PALETTE.find((g) => g.group === "Stairs")?.cards.find((c) => c.kind === "stairFromBelow");
    expect(card).toMatchObject({ name: "Stair from below", size: "0.90 × 2.60 m" });
  });
});

describe("its Properties (AC-01, AC-02)", () => {
  it("show Width and Depth, then Guards: Left, Right, End, Kind, Height; no Kind row for the piece, no Height section", () => {
    const all = fields(placed());
    expect(all.some((f) => f.id === "kind")).toBe(false);
    expect(all.some((f) => f.section === "Height")).toBe(false);
    const ids = all.map((f) => f.id);
    expect(ids.indexOf("depth")).toBeGreaterThan(ids.indexOf("width"));
    expect(ids.indexOf("below.left")).toBeGreaterThan(ids.indexOf("depth"));
    expect(guards(placed())).toEqual([["Left", "true"], ["Right", "true"], ["End", "true"], ["Kind", "railing"], ["Height", "1.00"]]);
    const kind = all.find((f) => f.id === "below.kind");
    expect(kind?.options?.map((o) => o.label)).toEqual(["Railing", "Glass"]);
    expect(all.filter((f) => f.section === "Guards" && f.id !== "below.kind" && f.id !== "below.height").every((f) => f.toggle === true)).toBe(true);
  });

  it("switching Left off is one setStairBelow; undo turns it back on", () => {
    const shell = selected();
    shell.ui({ type: "setField", fieldId: "below.left", value: "false" });
    expect(shell.doc().objects["sb/o0"]?.belowGuard).toEqual({ kind: "railing", left: false, right: true, end: true });
    shell.ui({ type: "undo" });
    expect(shell.doc().objects["sb/o0"]?.belowGuard).toEqual({ kind: "railing", left: true, right: true, end: true });
  });

  it("Glass and 0.90 change every side; a height past 1.10 changes nothing", () => {
    const shell = selected();
    shell.ui({ type: "setField", fieldId: "below.kind", value: "glass" });
    shell.ui({ type: "setField", fieldId: "below.height", value: "0.9" });
    expect(guards(shell.doc())).toEqual([["Left", "true"], ["Right", "true"], ["End", "true"], ["Kind", "glass"], ["Height", "0.90"]]);
    shell.ui({ type: "setField", fieldId: "below.height", value: "1.5" });
    expect(shell.doc().objects["sb/o0"]?.h).toEqual({ standard: 0.9 });
  });
});
