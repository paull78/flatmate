import { afterEach, describe, expect, it } from "vitest";
import type { DrawingSummary } from "../src/drawing";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings } from "./harness";

// Roof windows in Claude's tools (roofwin.10, .34, AC-08): add_roof_window takes a centre and a preset or sizes (Large by
// default), set_roof_window moves and resizes one, delete removes it, get_drawing lists them under the roof with the
// slope named as `falls` is; refusals are the words a person sees.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Edited = DrawingSummary & { result: { roofWindow?: string } };
function summary(r: Reply): Edited {
  expect(r.isError, r.text).toBe(false);
  return JSON.parse(r.text);
}

/** A 6.00 × 2.55 m outer box (0 to 6, 0 to 2.55) under a gable falling toward −y, its ridge at y 1.275. */
async function house(shape: "shed" | "gable" = "gable"): Promise<DrawingTools> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  summary(await tools.createProject({ name: "Roof" }));
  summary(await tools.drawRoom({ corner: { x: 0.1, y: 0.1 }, width: 5.8, depth: 2.35 }));
  summary(await tools.setCeiling({ shape, pitch: 30 }));
  return tools;
}

describe("add_roof_window", () => {
  it("with a centre only adds a Large one; the result gives its id; get_drawing lists it under the roof", async () => {
    const tools = await house();
    const s = summary(await tools.addRoofWindow({ centre: { x: 2, y: 0.6 } }));
    expect(s.result.roofWindow).toMatch(/\/r0$/);
    expect(s.roof?.windows).toEqual([{ id: s.result.roofWindow, centre: [2, 0.6], width: 0.78, length: 1.18, slope: "lower" }]); // points as [x, y], as get_drawing writes them
  });

  it("with a preset, or a width and a length", async () => {
    const tools = await house();
    summary(await tools.addRoofWindow({ centre: { x: 1, y: 0.6 }, preset: "small" }));
    const s = summary(await tools.addRoofWindow({ centre: { x: 4, y: 1.9 }, width: 1, length: 0.9 }));
    expect(s.roof?.windows?.map((w) => [w.width, w.length, w.slope])).toEqual(expect.arrayContaining([[0.55, 0.78, "lower"], [1, 0.9, "upper"]]));
  });

  it("refusals read as in the editor", async () => {
    const tools = await house();
    const across = await tools.addRoofWindow({ centre: { x: 2, y: 1.275 } });
    expect(across.isError).toBe(true);
    expect(across.text).toContain("A roof window lies within one slope");
    const flat = await house();
    summary(await flat.setCeiling({ shape: "flat" }));
    const refused = await flat.addRoofWindow({ centre: { x: 2, y: 0.6 } });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("A roof window sits in a sloped roof");
  });
});

describe("set_roof_window and delete", () => {
  it("moves and resizes it, a preset or sizes; what is left out stays", async () => {
    const tools = await house();
    const id = summary(await tools.addRoofWindow({ centre: { x: 2, y: 0.6 } })).result.roofWindow ?? "";
    const moved = summary(await tools.setRoofWindow({ window: id, centre: { x: 3, y: 0.6 } }));
    expect(moved.roof?.windows?.[0]).toMatchObject({ centre: [3, 0.6], width: 0.78, length: 1.18 });
    const wide = summary(await tools.setRoofWindow({ window: id, preset: "medium" }));
    expect(wide.roof?.windows?.[0]).toMatchObject({ centre: [3, 0.6], width: 0.78, length: 0.98 });
    const sized = summary(await tools.setRoofWindow({ window: id, width: 0.6 }));
    expect(sized.roof?.windows?.[0]).toMatchObject({ width: 0.6, length: 0.98 });
  });

  it("an unknown id is refused", async () => {
    const tools = await house();
    const r = await tools.setRoofWindow({ window: "nope/r0", centre: { x: 1, y: 1 } });
    expect(r.isError).toBe(true);
    expect(r.text).toContain("nope/r0");
  });

  it("delete removes it", async () => {
    const tools = await house();
    const id = summary(await tools.addRoofWindow({ centre: { x: 2, y: 0.6 } })).result.roofWindow ?? "";
    const gone = summary(await tools.delete({ ids: [id] }));
    expect(gone.roof?.windows ?? []).toEqual([]);
  });
});
