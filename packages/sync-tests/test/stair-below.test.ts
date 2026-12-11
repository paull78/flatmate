import { describe, expect, it } from "vitest";
import { Net, sharedRoom, type Client, run, firstState } from "./net";

// A stair from below's guard with two editors and the real server (spec: atticstair, AC-01 across editors;
// atticstair.03): a side switched off is one `setStairBelow`, an object edit that travels as its row and undoes through
// the editor's history.

const guardOf = (c: Client) => c.shell.doc().objects["sb/o0"]?.belowGuard;

describe("a stair from below with two editors", () => {
  it("Bob sees the left guard Alice switched off; undo restores it on both", async () => {
    const net = new Net();
    const { alice, bob } = await sharedRoom(net);
    run(alice, { type: "placeObject", deck: null, opId: "sb", state: firstState(alice), object: { kind: "stairFromBelow" }, at: { x: 2, y: 3.9 } });
    await net.settle();
    expect(guardOf(bob)).toEqual({ kind: "railing", left: true, right: true, end: true });

    run(alice, { type: "setStairBelow", objectId: "sb/o0", sides: { left: false } });
    await net.settle();
    expect([alice.shell.view().toast, bob.shell.view().toast]).toEqual([null, null]);
    expect(guardOf(bob)).toEqual({ kind: "railing", left: false, right: true, end: true });
    expect(bob.shell.doc()).toEqual(alice.shell.doc());

    alice.shell.key("z", { ctrl: true });
    await net.settle();
    expect(guardOf(alice)?.left).toBe(true);
    expect(guardOf(bob)?.left).toBe(true);
    expect(bob.shell.doc()).toEqual(alice.shell.doc());
  });
});
