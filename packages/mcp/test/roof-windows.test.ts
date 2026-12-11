import { afterEach, describe, expect, it } from "vitest";
import type { DrawingSummary } from "../src/drawing";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings, replyJson } from "./harness";

// Roof windows in Claude's tools (roofwin.10, .34, AC-08): add_roof_window takes a centre and a preset or sizes (Large by
// default), set_roof_window moves and resizes one, delete removes it, get_drawing lists them under the roof with the
// slope named as `falls` is; refusals are the words a person sees.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Edited = DrawingSummary & { result: { roofWindow?: string } };
const summary = (r: Reply): Edited => replyJson(r);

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

describe("on a hipped end (AC-14)", () => {
  it("on a hipped end: get_drawing names its slope; across a hip refused", async () => {
    const server = new TestServer();
    const claude = server.join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    summary(await tools.createProject({ name: "Hips" }));
    summary(await tools.drawRoom({ corner: { x: 0.1, y: 0.1 }, width: 5.8, depth: 3.8 })); // box 0 to 6 by 0 to 4
    summary(await tools.setCeiling({ shape: "gable", pitch: 45, ends: "left" }));
    const s = summary(await tools.addRoofWindow({ centre: { x: 0.6, y: 2.0 } }));
    expect(s.roof?.windows).toEqual([expect.objectContaining({ id: s.result.roofWindow, slope: "left" })]);
    const across = await tools.addRoofWindow({ centre: { x: 1.0, y: 1.2 } });
    expect(across.isError).toBe(true);
    expect(across.text).toContain("A roof window lies within one slope and keeps it");
  });
});

describe("set_roof_window and delete", () => {
  it("moves and resizes it, a preset or sizes; what is left out stays", async () => {
    const tools = await house();
    const id = summary(await tools.addRoofWindow({ centre: { x: 2, y: 0.6 } })).result.roofWindow ?? "";
    const moved = summary(await tools.setRoofWindow({ roofWindow: id, centre: { x: 3, y: 0.6 } }));
    expect(moved.roof?.windows?.[0]).toMatchObject({ centre: [3, 0.6], width: 0.78, length: 1.18 });
    const wide = summary(await tools.setRoofWindow({ roofWindow: id, preset: "medium" }));
    expect(wide.roof?.windows?.[0]).toMatchObject({ centre: [3, 0.6], width: 0.78, length: 0.98 });
    const sized = summary(await tools.setRoofWindow({ roofWindow: id, width: 0.6 }));
    expect(sized.roof?.windows?.[0]).toMatchObject({ width: 0.6, length: 0.98 });
  });

  it("an unknown id is refused", async () => {
    const tools = await house();
    const r = await tools.setRoofWindow({ roofWindow: "nope/r0", centre: { x: 1, y: 1 } });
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

describe("balcony windows (balconywin.06, .10, AC-08)", () => {
  it("add_roof_window type balcony makes a balcony window through the server; get_drawing names its type", async () => {
    const tools = await house("shed");
    const s = summary(await tools.addRoofWindow({ centre: { x: 3, y: 1.275 }, kind: "balcony" }));
    expect(s.roof?.windows).toEqual([{ id: s.result.roofWindow, centre: [3, 1.275], width: 0.94, length: 2.52, slope: "lower", type: "balcony" }]);
    // A plain window lists no type at all.
    const plain = summary(await tools.addRoofWindow({ centre: { x: 0.6, y: 1.275 }, preset: "small" }));
    expect(plain.roof?.windows?.find((w) => w.width === 0.55)).not.toHaveProperty("type");
  });

  it("a balcony preset alone makes a balcony window; with type plain it is refused", async () => {
    const tools = await house("shed");
    const s = summary(await tools.addRoofWindow({ centre: { x: 3, y: 1.275 }, preset: "balconyMedium" }));
    expect(s.roof?.windows?.[0]).toMatchObject({ width: 0.78, length: 2.52, type: "balcony" });
    const refused = await tools.addRoofWindow({ centre: { x: 1, y: 1.275 }, kind: "plain", preset: "balconyLarge" });
    expect(refused.isError).toBe(true);
    expect(refused.text).toContain("balconyLarge is a balcony window's preset; a plain window's are small, medium, large, wide");
  });

  it("set_roof_window type keeps the size; plain lists no type", async () => {
    const tools = await house("shed");
    const id = summary(await tools.addRoofWindow({ centre: { x: 3, y: 1.4 }, width: 0.94, length: 1.18 })).result.roofWindow ?? "";
    const balcony = summary(await tools.setRoofWindow({ roofWindow: id, kind: "balcony" }));
    expect(balcony.roof?.windows?.[0]).toMatchObject({ width: 0.94, length: 1.18, type: "balcony" });
    const plain = summary(await tools.setRoofWindow({ roofWindow: id, kind: "plain" }));
    expect(plain.roof?.windows?.[0]).toMatchObject({ width: 0.94, length: 1.18 });
    expect(plain.roof?.windows?.[0]).not.toHaveProperty("type");
  });

  it("get_drawing lists a blocked balcony zone with its blocker", async () => {
    const tools = await house("shed");
    const id = summary(await tools.addRoofWindow({ centre: { x: 3, y: 1.4 }, width: 0.94, length: 1.18, kind: "balcony" })).result.roofWindow ?? "";
    expect(summary(await tools.getDrawing({})).layouts[0]?.blocked).toEqual([]);
    const s = replyJson<DrawingSummary & { result: { object?: string } }>(await tools.placeObject({ layout: "s0", kind: "stool", centre: { x: 3, y: 1.3 } }));
    expect(s.layouts[0]?.blocked).toEqual([{ zone: `Balcony roof window ${id} zone`, by: `Stool (${s.result.object ?? ""})` }]);
  });
});
