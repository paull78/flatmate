import { describe, expect, it } from "vitest";
import { execute, smokeWaysAt, levels, type Command, type Document } from "@fm/domain";
import type { Primitive } from "../src/view/scene-types";
import { roomDoc, withCommands } from "./builders";
import { FakeShell } from "./fake-shell";

// What passes through a loft on its plan (chimney.03, .10; AC-03): a stove under the loft draws its pipe's outline at the
// loft's level, solid, as anything crossing the cut, and nothing refuses a bed on the loft over it. roomDoc: 6 × 4,
// ceiling 2.50; a Loft (top 2.15) over x 2–4, y 1–3; a stove at x 2.625–3.375, y 1.65–2.40, its pipe at about (3, 2.20).

const loft: Command = { type: "addDeck", opId: "l", preset: "loft", at: { x: 3, y: 2 }, w: 2, d: 2 };
const stove: Command = { type: "placeObject", deck: null, opId: "w", state: "s0", object: { kind: "woodStove" }, at: { x: 3, y: 2.4 } };
const LOFT = "l/k0";
const doc = (): Document => withCommands(roomDoc(), loft, stove);
const segments = (ps: readonly Primitive[]) => ps.filter((p): p is Extract<Primitive, { kind: "segment" }> => p.kind === "segment");
const objects = (shell: FakeShell): readonly Primitive[] => shell.scene().layers.find((l) => l.name === "objects")?.primitives ?? [];

describe("a smoke way on a loft's plan", () => {
  it("the loft's plan draws the pipe's outline, solid; the floor's does not add it", () => {
    const d = doc();
    const level = levels(d)[1];
    if (!level) throw new Error("no loft level");
    const ring = smokeWaysAt(d, level, "s0")[0]?.ring ?? [];
    expect(ring.length).toBeGreaterThan(8);
    const onRing = (s: Extract<Primitive, { kind: "segment" }>) => ring.some((p) => Math.hypot(p.x - s.a.x, p.y - s.a.y) < 1e-9);
    const shell = FakeShell.withDocument(d);
    shell.ui({ type: "setViewedLevel", deck: LOFT });
    const atLoft = segments(objects(shell)).filter(onRing);
    expect(atLoft).toHaveLength(ring.length);
    expect(atLoft.every((s) => s.dash === undefined)).toBe(true);
    const floor = FakeShell.withDocument(d);
    expect(segments(objects(floor)).filter(onRing)).toHaveLength(0);
  });

  it("a bed placed on the loft over the pipe is accepted (drawn, not a solid)", () => {
    const r = execute(doc(), { type: "placeObject", deck: LOFT, opId: "b", state: "s0", object: { kind: "mattress", size: { w: 1.4, d: 1.9 } }, at: { x: 3, y: 2.95 } }); // x 2.3–3.7, y 1.05–2.95: over the pipe
    expect(r.ok ? "accepted" : r.error.message).toBe("accepted");
  });
});
