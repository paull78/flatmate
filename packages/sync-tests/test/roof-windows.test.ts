import { describe, expect, it } from "vitest";
import { jointAt } from "@fm/editor/testing";
import { roofWindowView, validateDocument, type Command, type Document } from "@fm/domain";
import { Net, sharedRoom, type Client } from "./net";

// Roof windows with two editors and the real server (roofwin.14, .19, AC-09). Both edits run before either client hears
// from the server; `first` reaches it first. The shared room is 6 × 4 m on centrelines (outer box −0.1…6.1 × −0.1…4.1),
// under a shed falling −y at 30°. A window's commands depend on the ceiling row only, so two edits that break the rule
// together are caught by the server's whole-document check: the second is refused as invalid, "A roof window would
// not fit".

const run = (c: Client, command: Command): void => void c.shell.send({ type: "command", command });
const EDGE: Command = { type: "addRoofWindow", opId: "edge", at: { x: 5.71, y: 2 }, w: 0.78, l: 1.18 }; // flush with the box's right side, x 6.1

async function race(net: Net, first: Client, second: Client): Promise<void> {
  first.pump();
  second.pump();
  await net.settle();
}

function expectConverged(alice: Client, bob: Client): Document {
  const doc = alice.shell.doc();
  expect(bob.shell.doc()).toEqual(doc);
  expect(validateDocument(doc)).toEqual({ ok: true, value: undefined });
  return doc;
}

async function underShed(...more: Command[]): Promise<{ net: Net; alice: Client; bob: Client }> {
  const net = new Net();
  const { alice, bob } = await sharedRoom(net);
  for (const c of [{ type: "setCeiling", shape: "shed", pitch: 30, falls: "-y", height: 2.5 } satisfies Command, ...more]) {
    run(alice, c);
    await net.settle();
  }
  return { net, alice, bob };
}

/** The right wall's two joints moved inward by `by`: the box shrinks from x 6.1. */
function rightWallIn(doc: Document, by: number): Command {
  const a = jointAt(doc, { x: 6, y: 0 });
  const b = jointAt(doc, { x: 6, y: 4 });
  return { type: "moveJoints", moves: [{ jointId: a, to: { x: 6 - by, y: 0 } }, { jointId: b, to: { x: 6 - by, y: 4 } }] };
}

describe("roof windows shared (AC-09)", () => {
  it("a window added by one client appears on the other; undo removes it on both", async () => {
    const { net, alice, bob } = await underShed();
    run(alice, { type: "addRoofWindow", opId: "sky", at: { x: 3, y: 2 }, w: 0.78, l: 1.18 });
    await net.settle();
    expect(roofWindowView(bob.shell.doc(), "sky/r0")).not.toBeNull();
    alice.shell.ui({ type: "undo" });
    await net.settle();
    expect(roofWindowView(bob.shell.doc(), "sky/r0")).toBeNull();
    expectConverged(alice, bob);
  });

  it.each(["wall", "window"] as const)("› a wall moved inward against a window added at the box's edge (the %s first)", async (winner) => {
    const { net, alice, bob } = await underShed();
    run(alice, rightWallIn(alice.shell.doc(), 0.2));
    run(bob, EDGE);
    await (winner === "wall" ? race(net, alice, bob) : race(net, bob, alice));
    const doc = expectConverged(alice, bob);
    const loser = winner === "wall" ? bob : alice;
    expect(loser.shell.view().toast).toBe("A roof window would not fit");
    if (winner === "wall") expect(roofWindowView(doc, "edge/r0")).toBeNull();
    else expect(roofWindowView(doc, "edge/r0")).not.toBeNull();
  });

  it("a wall moved elsewhere and a window moved at once both land: no false conflict (roofwin.14)", async () => {
    const { net, alice, bob } = await underShed({ type: "addRoofWindow", opId: "sky", at: { x: 3, y: 2 }, w: 0.78, l: 1.18 });
    run(alice, rightWallIn(alice.shell.doc(), 0.2));
    run(bob, { type: "setRoofWindow", id: "sky/r0", at: { x: 2.5, y: 2 } });
    await race(net, alice, bob);
    const doc = expectConverged(alice, bob);
    expect(roofWindowView(doc, "sky/r0")?.at).toEqual({ x: 2.5, y: 2 });
    expect(jointAt(doc, { x: 5.8, y: 0 })).toBeTruthy();
  });
});
