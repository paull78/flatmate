import { afterEach, describe, expect, it } from "vitest";
import type { DrawingSummary } from "../src/drawing";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings, replyJson, listed } from "./harness";

// A stair from below in Claude's tools (spec: atticstair, AC-07; atticstair.08, .12): place_object takes its guard and
// sides, set_stair_below changes them, get_drawing lists both. A 4 × 5 room; its centre at (1, 2.5).

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Edited = DrawingSummary & { result: { object?: string; deck?: string } };
const summary = (r: Reply): Edited => replyJson(r);

async function room(): Promise<DrawingTools> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  summary(await tools.createProject({ name: "Attic" }));
  summary(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 4, depth: 5 }));
  return tools;
}
const placed = async (tools: DrawingTools, more: Record<string, unknown> = {}): Promise<string> =>
  summary(await tools.placeObject({ layout: "s0", kind: "stairFromBelow", centre: { x: 1, y: 2.5 }, ...more })).result.object ?? "";

describe("place_object and get_drawing (AC-07)", () => {
  it("a new one lists guard railing 1.00 and sides left, right and end", async () => {
    const tools = await room();
    const id = await placed(tools);
    expect(listed(summary(await tools.getDrawing()), id)).toMatchObject({ guard: { kind: "railing", height: 1 }, sides: { left: true, right: true, end: true } });
  });

  it("takes guard glass 0.90 and its left side off", async () => {
    const tools = await room();
    const id = await placed(tools, { guard: { kind: "glass", height: 0.9 }, sides: { left: false } });
    expect(listed(summary(await tools.getDrawing()), id)).toMatchObject({ guard: { kind: "glass", height: 0.9 }, sides: { left: false, right: true, end: true } });
  });

  it("a guard on another kind, or a guard 2.00 high, is refused", async () => {
    const tools = await room();
    const sofa = await tools.placeObject({ layout: "s0", kind: "sofa", centre: { x: 2, y: 4 }, guard: { kind: "glass" } });
    expect(sofa.isError).toBe(true);
    expect(sofa.text).toContain("Stair from below");
    const high = await tools.placeObject({ layout: "s0", kind: "stairFromBelow", centre: { x: 1, y: 2.5 }, guard: { height: 2 } });
    expect(high.isError).toBe(true);
    expect(high.text).toContain("0.30 to 1.10");
  });

  it("on a platform it is refused with the domain's reason (a loft under a 2.50 ceiling is refused first for its height)", async () => {
    const tools = await room();
    const deck = summary(await tools.addDeck({ preset: "platform", centre: { x: 2, y: 3.85 }, width: 3.8, depth: 2.1 })).result.deck ?? "";
    const r = await tools.placeObject({ layout: "s0", kind: "stairFromBelow", centre: { x: 2, y: 3.85 }, width: 0.9, depth: 0.6, on: deck });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("stands on the floor only");
  });
});

describe("set_stair_below (AC-07)", () => {
  it("turns its end off: get_drawing lists two sides on; then Glass at 0.90", async () => {
    const tools = await room();
    const id = await placed(tools);
    summary(await tools.setStairBelow({ object: id, sides: { end: false } }));
    expect(listed(summary(await tools.getDrawing()), id)).toMatchObject({ sides: { left: true, right: true, end: false } });
    summary(await tools.setStairBelow({ object: id, guard: { kind: "glass", height: 0.9 } }));
    expect(listed(summary(await tools.getDrawing()), id)).toMatchObject({ guard: { kind: "glass", height: 0.9 }, sides: { end: false } });
  });

  it("on a sofa, or an object that isn't there, is refused", async () => {
    const tools = await room();
    const sofa = summary(await tools.placeObject({ layout: "s0", kind: "sofa", centre: { x: 2, y: 4 } })).result.object ?? "";
    const r = await tools.setStairBelow({ object: sofa, sides: { left: false } });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("Stair from below");
    expect((await tools.setStairBelow({ object: "nope", sides: { left: false } })).isError).toBe(true);
  });

  it("a sofa lists no guard", async () => {
    const tools = await room();
    const sofa = summary(await tools.placeObject({ layout: "s0", kind: "sofa", centre: { x: 2, y: 4 } })).result.object ?? "";
    expect(listed(summary(await tools.getDrawing()), sofa)).not.toHaveProperty("guard");
  });
});
