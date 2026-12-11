import { describe, expect, it } from "vitest";
import { Net, sharedRoom, type Client, run, firstState } from "./net";

// A piece's colour with two editors and the real server (spec: colours, AC-09; colours.05): an object edit through
// `setObjectColour`, so it travels as one changed object row and is undone through the editor's history.

const colourOf = (c: Client, id: string) => c.shell.doc().objects[id]?.colour;

describe("a piece's colour with two editors", () => {
  it("Bob sees the sofa Alice coloured; undo clears it on both", async () => {
    const net = new Net();
    const { alice, bob } = await sharedRoom(net);
    run(alice, { type: "placeObject", deck: null, opId: "sofa", state: firstState(alice), object: { kind: "sofa" }, at: { x: 3, y: 3.9 } });
    await net.settle();
    expect(colourOf(bob, "sofa/o0")).toBeUndefined();

    run(alice, { type: "setObjectColour", objectIds: ["sofa/o0"], colour: "#2c3e5c" });
    await net.settle();
    expect([alice.shell.view().toast, bob.shell.view().toast]).toEqual([null, null]);
    expect(colourOf(bob, "sofa/o0")).toBe("#2c3e5c");
    expect(bob.shell.doc()).toEqual(alice.shell.doc());

    alice.shell.key("z", { ctrl: true });
    await net.settle();
    expect(colourOf(alice, "sofa/o0")).toBeUndefined();
    expect(colourOf(bob, "sofa/o0")).toBeUndefined();
    expect(bob.shell.doc()).toEqual(alice.shell.doc());
  });
});
