import { describe, expect, it } from "vitest";
import { execute, unwrap, type Document } from "@fm/domain";
import { brokenApart } from "../src/break-apart";
import { PIECE_SWATCHES } from "../src/colours";
import { clearRoomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { view3dItems } from "../src/view3d/items";

// A colour across layouts, undo and Break apart (spec: colours, AC-05, AC-09; colours.05, .15): one of the object's own
// fields, so every layout shows it and one edit is one undo step.

const NIGHT = "n/s0";
const WALNUT = PIECE_SWATCHES.wood.find((s) => s.name === "Walnut")?.colour ?? "";
const NAVY = PIECE_SWATCHES.fabric.find((s) => s.name === "Navy")?.colour ?? "";
const room = (): Document => clearRoomDoc(10, 8, "r");
const colourOf = (doc: Document, id: string): string | undefined => doc.objects[id]?.colour;

describe("a colour across layouts and Break apart (AC-05, colours.15)", () => {
  it("breaking apart a Walnut dining set gives a Walnut table and uncoloured chairs", () => {
    const doc = withCommands(room(), { type: "placeObject", linked: false, deck: null, opId: "set", state: "s0", object: { kind: "seatedDining" }, at: { x: 5, y: 5 } },
      { type: "setObjectColour", objectIds: ["set/o0"], colour: WALNUT });
    const b = brokenApart(doc, "set/o0");
    if (!b.ok) throw new Error(b.error);
    const after = unwrap(execute(doc, { type: "placePieces", opId: "b", ...b.value })).doc;
    const pieces = Object.values(after.objects);
    expect(pieces.filter((o) => o.kind !== "chair").map((o) => o.colour)).toEqual([WALNUT]);
    expect(pieces.filter((o) => o.kind === "chair").length).toBeGreaterThan(0);
    expect(pieces.filter((o) => o.kind === "chair").every((o) => o.colour === undefined)).toBe(true);
  });

  it("a colour set in Day shows in Night, for a linked piece and for an exception standing in both", () => {
    const doc = withCommands(room(),
      { type: "addState", opId: "n", name: "Night" },
      { type: "placeObject", linked: true, deck: null, opId: "a", state: "s0", object: { kind: "sofa" }, at: { x: 3, y: 7.9 } },
      { type: "placeObject", linked: false, deck: null, opId: "b", state: "s0", object: { kind: "armchair" }, at: { x: 7, y: 7.9 } },
      { type: "placeObject", deck: null, opId: "b2", state: NIGHT, object: { existing: "b/o0" }, at: { x: 8, y: 7.9 } });
    const shell = FakeShell.withDocument(doc);
    expect(Object.values(shell.doc().placements).filter((p) => p.state === NIGHT).map((p) => p.object).sort()).toEqual(["a/o0", "b/o0"]);
    shell.state = { ...shell.state, selection: [{ table: "placements", id: "a/p0" }] };
    shell.ui({ type: "setField", fieldId: "colour", value: NAVY });
    shell.state = { ...shell.state, selection: [{ table: "placements", id: "b/p0" }] };
    shell.ui({ type: "setField", fieldId: "colour", value: NAVY });
    // Night's 3D items carry the colour: the linked sofa and the exception armchair alike.
    const night = view3dItems(shell.doc(), NIGHT).flatMap((i) => (i.item === "piece" ? [[i.object, i.colour]] : []));
    expect(night.sort()).toEqual([["a/o0", NAVY], ["b/o0", NAVY]]);
  });

  it("setting a colour is one undo step; undo restores the previous colour, redo reapplies it", () => {
    const doc = withCommands(room(), { type: "placeObject", deck: null, opId: "a", state: "s0", object: { kind: "sofa" }, at: { x: 3, y: 7.9 } });
    const shell = FakeShell.withDocument(doc);
    shell.state = { ...shell.state, selection: [{ table: "placements", id: "a/p0" }] };
    shell.ui({ type: "setField", fieldId: "colour", value: NAVY });
    shell.ui({ type: "setField", fieldId: "colourHex", value: "#123456" });
    expect(colourOf(shell.doc(), "a/o0")).toBe("#123456");
    shell.ui({ type: "undo" });
    expect(colourOf(shell.doc(), "a/o0")).toBe(NAVY);
    shell.ui({ type: "undo" });
    expect(colourOf(shell.doc(), "a/o0")).toBeUndefined();
    shell.ui({ type: "redo" });
    expect(colourOf(shell.doc(), "a/o0")).toBe(NAVY);
  });
});
