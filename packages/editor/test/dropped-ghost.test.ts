import { describe, expect, it } from "vitest";
import { STRUCTURE_DEFAULTS, roofMembers, validateDocument, type Command, type Document, type LayoutObject } from "@fm/domain";
import type { Primitive } from "../src/view/scene-types";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { ghost } from "./scene-readers";
import { ceiling } from "./kit";

// A piece that fits lower (fitlower.02, AC-04): after today's search and today's lowering, a hung piece that still
// doesn't fit keeps its height and drops to the highest elevation that does. roomDoc's room is 6 × 4, inner faces
// x 0.1–5.9, y 0.1–3.9; a wall light is 0.12 × 0.12, 0.22 tall at 1.70, its back flush on the north wall here.

const AT_WALL = { x: 3, y: 3.83 };

function open(doc: Document, kind: string): FakeShell {
  expect(validateDocument(doc)).toEqual({ ok: true, value: undefined });
  const shell = FakeShell.withDocument(doc);
  shell.ui({ type: "pickKind", kind });
  return shell;
}
const presence = (shell: FakeShell): readonly Primitive[] => shell.scene().layers.find((l) => l.name === "presence")?.primitives ?? [];
const plateText = (shell: FakeShell): string | null => {
  for (const p of presence(shell)) if (p.kind === "text") return p.text;
  return null;
};
const objectsOf = (shell: FakeShell, kind: string): LayoutObject[] => Object.values(shell.doc().objects).filter((o) => o.kind === kind);
const field = (shell: FakeShell, id: string): string | undefined => {
  const { properties } = shell.view();
  return "fields" in properties ? properties.fields.find((f) => f.id === id)?.value : undefined;
};
const room = (height: number, ...more: Command[]): Document => withCommands(roomDoc(), ceiling(height), ...more);

describe("a hung piece drops to fit", () => {
  it("under a 1.75 ceiling a wall light fits at 1.53, keeping 0.22: note, click, Properties", () => {
    const shell = open(room(1.75), "wallLight");
    shell.moveTo(AT_WALL);
    expect(ghost(shell)).toMatchObject({ fits: true, range: { bottom: 1.53, top: 1.75 }, dropped: { z: 1.53, from: 1.7, under: null } });
    expect(ghost(shell)?.lowered).toBeUndefined();
    expect(plateText(shell)).toBe("Elevation 1.53 m · default 1.70 · under the ceiling");
    shell.click(AT_WALL);
    expect(objectsOf(shell, "wallLight")).toMatchObject([{ h: { standard: 0.22 }, z: { standard: 1.53 } }]);
    expect(shell.view().toast).toBeNull();
    shell.key("Escape");
    shell.click({ x: 3, y: 3.84 });
    expect(field(shell, "elevation.standard")).toBe("1.53");
    shell.ui({ type: "setField", fieldId: "elevation.standard", value: "1.2" });
    expect(objectsOf(shell, "wallLight")).toMatchObject([{ z: { standard: 1.2 } }]);
  });

  it("where it fits it keeps 1.70, with no note", () => {
    const shell = open(room(2.5), "wallLight");
    shell.moveTo(AT_WALL);
    expect(ghost(shell)).toMatchObject({ fits: true, range: { bottom: 1.7 } });
    expect(ghost(shell)?.dropped).toBeUndefined();
    expect(plateText(shell)).toBeNull();
  });

  it("where getting shorter fits, it gets shorter as today: 0.18 at 1.70 under 1.88", () => {
    const shell = open(room(1.88), "wallLight");
    shell.moveTo(AT_WALL);
    expect(ghost(shell)).toMatchObject({ fits: true, lowered: { h: 0.18, from: 0.22 } });
    expect(ghost(shell)?.dropped).toBeUndefined();
  });

  it("a piece standing on the floor never drops: a wardrobe under a 1.50 ceiling stays red", () => {
    const shell = open(room(1.5), "wardrobe");
    shell.moveTo({ x: 3, y: 2 });
    expect(ghost(shell)).toMatchObject({ fits: false });
    expect(ghost(shell)?.dropped).toBeUndefined();
  });

  it("another piece under it still refuses: the ghost stays red", () => {
    const shelf: Command = { type: "placeObject", deck: null, opId: "case", state: "s0", object: { kind: "shelf", size: { w: 0.8, d: 0.3, h: 1.6 } }, at: { x: 3, y: 3.9 } };
    const shell = open(room(1.75, shelf), "wallLight");
    shell.moveTo(AT_WALL);
    expect(ghost(shell)).toMatchObject({ fits: false });
  });

  it("one command, one undo", () => {
    const shell = open(room(1.75), "wallLight");
    shell.moveTo(AT_WALL);
    shell.click(AT_WALL);
    expect(objectsOf(shell, "wallLight")).toHaveLength(1);
    shell.key("z", { meta: true });
    expect(objectsOf(shell, "wallLight")).toHaveLength(0);
  });
});

// dropclear AC-04: under a gable from eaves 1.00 at 40° with its structure shown, the note names the member that limits
// the drop.
describe("a hung piece drops under the roof's members", () => {
  const GABLE: Command = { type: "setCeiling", height: 1.0, shape: "gable", pitch: 40, falls: "-y" };
  const STRUCTURE: Command = { type: "setRoofStructure", structure: { ...STRUCTURE_DEFAULTS } };

  it("under a rafter the note says so, and the click places it clear of it", () => {
    const doc = withCommands(roomDoc(), GABLE, STRUCTURE);
    const rafter = roofMembers(doc).find((m) => m.kind === "rafter" && m.a.x > 2.5 && m.a.x < 3.5);
    if (!rafter) throw new Error("no rafter");
    const at = { x: rafter.a.x, y: 0.7 }; // the slope about 1.6 high: too low to shorten a wall light, so it drops
    const shell = open(doc, "wallLight");
    shell.moveTo(at);
    const dropped = ghost(shell)?.dropped;
    expect(dropped).toMatchObject({ from: 1.7, under: null, member: "rafter" });
    expect(plateText(shell)).toBe(`Elevation ${(dropped?.z ?? 0).toFixed(2)} m · default 1.70 · under a rafter`);
    const plain = open(withCommands(roomDoc(), GABLE), "wallLight");
    plain.moveTo(at);
    expect(ghost(plain)?.dropped?.member).toBeUndefined();
    expect(ghost(plain)?.dropped?.z ?? 0).toBeGreaterThan(dropped?.z ?? 0); // the surface alone lets it higher
    shell.click(at);
    expect(objectsOf(shell, "wallLight")).toMatchObject([{ h: { standard: 0.22 }, z: { standard: dropped?.z } }]);
  });
});
