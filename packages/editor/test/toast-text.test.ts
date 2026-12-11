import { describe, expect, it } from "vitest";
import { execute, levelOf, motifDefaults, type Command, type Document, type Finish } from "@fm/domain";
import { noFloorAt, reasonOf, refusalText } from "../src/toast-text";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";
import { south } from "./kit";

// Refusal toasts in plain words (spec item 9, AC-20), for the command event too; Claude's MCP replies keep the domain's
// IDs through the MCP server's own execute pre-check (arch-review R-09).
// roomDoc's bottom wall runs from (0, 0) to (6, 0); the door d/d0 spans x 2.6–3.4 on it.
const withOpening = (kind: "swing" | "window"): Document => withCommands(roomDoc(), { type: "addOpening", opId: "d", wall: south(roomDoc()), kind, offset: 2.6 });

describe("a wall edit that breaks a To ceiling window names the window's limit (sweep AC-05)", () => {
  // roomDoc under a gable falling -y, eave 1.20, 45°: on the east wall (x 6) a To ceiling window at y 0.4–1.4 has its
  // low end's top at 1.20 + 0.50 − 0.10 = 1.60 m over its 1.50 sill. Lowering the eave to 1.00 breaks it, with I12's
  // plain words. A wall edit that does the same (a joint dropped to shrink the box) reports the same violation: its toast
  // must say the window's limit, not "A wall can't end inside a window", since no opening is cut.
  const east = (doc: Document): string => Object.entries(doc.walls).find(([, w]) => doc.joints[w.a]?.x === 6 && doc.joints[w.b]?.x === 6)?.[0] ?? "";
  it("toasts \"The ceiling comes down below the window's sill at one end\", not a wall ending inside it", () => {
    const gable = withCommands(roomDoc(), { type: "setCeiling", shape: "gable", falls: "-y", height: 1.2, pitch: 45 });
    const wall = east(gable);
    const a = gable.joints[gable.walls[wall]?.a ?? ""]?.y ?? 0;
    const doc = withCommands(gable, { type: "addOpening", opId: "w", wall, kind: "window", offset: a === 0 ? 0.4 : 4 - 1.4, width: 1, sill: 1.5, head: "ceiling" });
    const lower: Command = { type: "setCeiling", height: 1 };
    const r = execute(doc, lower);
    if (r.ok) throw new Error("the lower eave should be refused");
    const plain = "The ceiling comes down below the window's sill at one end";
    expect(refusalText(r.error, doc, lower)).toBe(plain);
    const wallEdits: Command[] = [
      { type: "addWall", opId: "x", from: { at: { x: 6, y: 4 } }, to: { at: { x: 7, y: 4 } } },
      { type: "connectJoint", opId: "c", jointId: gable.walls[wall]?.b ?? "", to: { x: 6, y: 3 } },
    ];
    for (const cmd of wallEdits) expect(refusalText(r.error, doc, cmd)).toBe(plain);
  });
});

describe("refusal toasts in plain words (AC-20)", () => {
  it('a door added over another door toasts "This door would overlap a door on this wall"', () => {
    const shell = FakeShell.withDocument(withOpening("swing"));
    shell.key("d");
    shell.click({ x: 3.2, y: 0.05 });
    expect(Object.keys(shell.doc().openings)).toEqual(["d/d0"]);
    expect(shell.view().toast).toBe("This door would overlap a door on this wall");
  });

  it('a door added over a window toasts "This door would overlap a window on this wall"', () => {
    const shell = FakeShell.withDocument(withOpening("window"));
    shell.key("d");
    shell.click({ x: 3.2, y: 0.05 });
    expect(shell.view().toast).toBe("This door would overlap a window on this wall");
  });

  it('a window added over a door toasts "This window would overlap a door on this wall"', () => {
    const shell = FakeShell.withDocument(withOpening("swing"));
    shell.ui({ type: "pickOpeningKind", kind: "window" });
    shell.click({ x: 2.4, y: 0.05 });
    expect(shell.view().toast).toBe("This window would overlap a door on this wall");
  });

  it('a door dragged past the wall\'s end toasts "This door doesn\'t fit on its wall"', () => {
    const shell = FakeShell.withDocument(withOpening("swing"));
    shell.moveTo({ x: 3, y: 0 });
    shell.down({ x: 3, y: 0 });
    shell.moveTo({ x: 6.5, y: 0 });
    shell.up({ x: 6.5, y: 0 });
    expect(shell.view().toast).toBe("This door doesn't fit on its wall");
  });

  it('a corner dragged so the wall no longer holds its door toasts "A door doesn\'t fit on its wall"', () => {
    const shell = FakeShell.withDocument(withOpening("swing"));
    shell.drag({ x: 6, y: 0 }, { x: 3.1, y: 0 });
    expect(shell.doc()).toEqual(withOpening("swing"));
    expect(shell.view().toast).toBe("A door doesn't fit on its wall");
  });

  it('a wall ending inside a door toasts "A wall can\'t end inside a door"', () => {
    const shell = FakeShell.withDocument(withOpening("swing"));
    shell.key("w");
    shell.click({ x: 3, y: 2 });
    shell.click({ x: 3, y: 0 });
    expect(Object.keys(shell.doc().walls)).toHaveLength(4);
    expect(shell.view().toast).toBe("A wall can't end inside a door");
  });

  it("the wall-split refusal toast comes from its violation and command, not from the message text (arch-review R-09)", () => {
    const doc = withOpening("window");
    const id = Object.keys(doc.openings)[0] ?? "";
    const wall = doc.openings[id]?.wall ?? "";
    const error = {
      kind: "topology" as const,
      message: "any wording",
      violations: [{ invariant: "I12" as const, message: "any wording", entities: [{ table: "openings" as const, id }, { table: "walls" as const, id: wall }] }],
    };
    const cmd = { type: "addWall" as const, opId: "x", from: { at: { x: 3, y: 2 } }, to: { at: { x: 3, y: 0 } } };
    expect(refusalText(error, doc, cmd)).toBe("A wall can't end inside a window");
  });

  it("no refusal toast names an opening or a wall ID", () => {
    const shell = FakeShell.withDocument(withOpening("swing"));
    shell.key("d");
    shell.click({ x: 3.2, y: 0.05 });
    const text = shell.view().toast ?? "";
    expect(text).not.toContain("d/d0");
    expect(text).not.toContain(south(shell.doc()));
  });

  it("the command event toasts in plain words like any tool; Claude's replies keep the IDs through the MCP pre-check (arch-review R-09)", () => {
    const doc = withOpening("swing");
    const shell = FakeShell.withDocument(doc);
    shell.send({ type: "command", command: { type: "addOpening", opId: "e", wall: south(doc), kind: "swing", offset: 3 } });
    expect(shell.view().toast).toBe("This door would overlap a door on this wall");
  });

  it("on a 2.03 m half wall a door dragged past the wall's end toasts that it doesn't fit, not a height text (decks.17, sills.02)", () => {
    const low = withCommands(roomDoc(), { type: "setWallTop", wallId: south(roomDoc()), top: 2.03 });
    const shell = FakeShell.withDocument(withCommands(low, { type: "addOpening", opId: "d", wall: south(roomDoc()), kind: "swing", offset: 2.6 }));
    shell.moveTo({ x: 3, y: 0 });
    shell.down({ x: 3, y: 0 });
    shell.moveTo({ x: 6.5, y: 0 });
    shell.up({ x: 6.5, y: 0 });
    expect(shell.view().toast).toBe("This door doesn't fit on its wall");
  });

  it("a wall with a door lowered to 2.19 m toasts the door's head and the new top; to 2.20 m it is lowered (sills.02)", () => {
    const shell = FakeShell.withDocument(withOpening("swing"));
    const wallId = south(roomDoc());
    shell.send({ type: "command", command: { type: "setWallTop", wallId, top: 2.19 } });
    expect([shell.doc().walls[wallId]?.top, shell.view().toast]).toEqual(["ceiling", "A door's head must be at least 0.10 m under its wall's top, at 2.19 m"]);
    shell.send({ type: "command", command: { type: "setWallTop", wallId, top: 2.2 } });
    expect(shell.doc().walls[wallId]?.top).toBe(2.2);
  });
});

describe("the no-floor toast (spec \"Placing at a level\", levels.16)", () => {
  it("› noFloorAt names the level", () => {
    const doc = withCommands(roomDoc(), { type: "addDeck", opId: "loft", preset: "loft", at: { x: 1.4, y: 2.2 }, w: 2, d: 1.6 });
    expect(noFloorAt(levelOf(doc, "loft/k0"))).toBe("No floor at +2.15 here");
    const higher = withCommands(doc, { type: "setCeiling", height: 3.2 }, { type: "setDeck", deckId: "loft/k0", top: 2.3 });
    expect(noFloorAt(levelOf(higher, "loft/k0"))).toBe("No floor at +2.30 here");
  });
});

// Every command that carries a finish reads its refusal as a field's name (finishes.48; knownbugs AC-06): the domain
// names the field by its path for Claude ("finish.size must be 0.10–0.40").
describe("a finish refused by any command toasts the field's name", () => {
  const planks = motifDefaults("planks");
  const small: Finish = { ...planks, size: 0.05 };
  const doc = withCommands(roomDoc(),
    { type: "labelZone", id: "main", at: { x: 3, y: 2 }, name: "Main", finish: null },
    { type: "setCeiling", shape: "shed" });
  const wall = south(doc);
  const roofSmall: Finish = { ...motifDefaults("roofTiles"), size: 0.05 };

  it.each<[string, Command, string]>([
    ["setRoomWallFinishes, finish", { type: "setRoomWallFinishes", labelId: "main", part: "finish", finish: small }, "Size must be 0.10–0.40"],
    ["setRoomWallFinishes, lower", { type: "setRoomWallFinishes", labelId: "main", part: "lower", finish: small, height: 1.2 }, "Size must be 0.10–0.40"],
    ["setRoomWallFinishes, height", { type: "setRoomWallFinishes", labelId: "main", part: "lower", finish: planks, height: 5 }, "Height must be 0.10–3.00"],
    ["setOutsideFinish, finish", { type: "setOutsideFinish", part: "finish", finish: small }, "Size must be 0.10–0.40"],
    ["setOutsideFinish, height", { type: "setOutsideFinish", part: "lower", finish: planks, height: 5 }, "Height must be 0.10–3.00"],
    ["setRoofCovering", { type: "setRoofCovering", finish: roofSmall }, "Size must be 0.15–0.40"],
    ["setWallSide, finish", { type: "setWallSide", wallId: wall, side: "left", finish: small, lower: null }, "Size must be 0.10–0.40"],
    ["setWallSide, lower", { type: "setWallSide", wallId: wall, side: "left", finish: planks, lower: small, height: 1.2 }, "Size must be 0.10–0.40"],
    ["setWallSide, height", { type: "setWallSide", wallId: wall, side: "left", finish: planks, lower: planks, height: 5 }, "Height must be 0.10–3.00"],
    ["setWallFinish, height (as before)", { type: "setWallFinish", wallId: wall, side: "left", part: "lower", finish: planks, height: 5 }, "Height must be 0.10–3.00"],
  ])("%s", (_, cmd, toast) => {
    expect(reasonOf(doc, cmd)).toBe(toast);
  });

  it("a finish that is fine toasts nothing", () => {
    expect(reasonOf(doc, { type: "setOutsideFinish", part: "finish", finish: planks })).toBeNull();
  });
});
