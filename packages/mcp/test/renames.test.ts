import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import type { DrawingSummary } from "../src/drawing";
import { SCHEMAS } from "../src/schemas";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings, replyJson } from "./harness";

// The tools' renames (toolsreview AC-02): one word per idea across the tools, and one form for a value going in and
// coming out. Roof windows take `kind` and `roofWindow`; copy_layout names its source `layout`; add_stair names the
// deck it reaches `reaches`; a window to the ceiling is `height: "ceiling"`; every reply's `layout` is the bare id.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Result = { roofWindow?: string; layout?: unknown; object?: string; objects?: string[]; deck?: string; opening?: string };
type Edited = DrawingSummary & { result: Result };
const summary = (r: Reply): Edited => replyJson(r);
const parse = <K extends keyof typeof SCHEMAS>(tool: K, input: unknown) => z.object(SCHEMAS[tool]).safeParse(input);

/** A 5.8 × 2.35 room under a 30° gable falling toward −y; its right wall a gable end at x 5.9. */
async function house(): Promise<{ tools: DrawingTools; right: string }> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  summary(await tools.createProject({ name: "Renames" }));
  const room = summary(await tools.drawRoom({ corner: { x: 0.1, y: 0.1 }, width: 5.8, depth: 2.35 }));
  summary(await tools.setCeiling({ shape: "gable", pitch: 30 }));
  const right = room.walls.find((w) => w.from[0] === 5.9 && w.to[0] === 5.9)?.id ?? "";
  return { tools, right };
}

describe("roof windows take kind and roofWindow (toolsreview AC-02)", () => {
  it("the schemas take kind and roofWindow, and no longer type or window", () => {
    expect(parse("add_roof_window", { centre: { x: 2, y: 0.6 }, kind: "balcony" }).success).toBe(true);
    expect(Object.keys(SCHEMAS.add_roof_window)).not.toContain("type");
    expect(parse("set_roof_window", { roofWindow: "p/r0", kind: "plain" }).success).toBe(true);
    expect(parse("set_roof_window", { window: "p/r0" }).success).toBe(false);
    expect(Object.keys(SCHEMAS.set_roof_window)).not.toContain("type");
  });

  it("add_roof_window with kind balcony, then set_roof_window by roofWindow to plain", async () => {
    const { tools } = await house();
    const added = summary(await tools.addRoofWindow({ centre: { x: 2, y: 0.6 }, kind: "balcony", width: 0.94, length: 1.1 }));
    const id = added.result.roofWindow ?? "";
    expect(added.roof?.windows?.[0]).toMatchObject({ id, type: "balcony" }); // the listing keeps its key (listing keys are out of scope)
    const set = summary(await tools.setRoofWindow({ roofWindow: id, kind: "plain" }));
    expect(set.result).toEqual({ roofWindow: id });
    expect(set.roof?.windows?.[0]).not.toHaveProperty("type");
  });
});

describe("copy_layout copies `layout` (toolsreview AC-02)", () => {
  it("takes the layout to copy as layout, and no longer from", async () => {
    expect(parse("copy_layout", { layout: "p/s0", name: "Night" }).success).toBe(true);
    expect(parse("copy_layout", { from: "p/s0", name: "Night" }).success).toBe(false);
    const { tools } = await house();
    const copied = summary(await tools.copyLayout({ layout: "s0", name: "Night" }));
    expect(copied.layouts.map((l) => l.name)).toEqual(["Layout", "Night"]);
  });
});

describe("add_stair takes the deck it reaches as reaches (toolsreview AC-02)", () => {
  it("takes reaches, and no longer deck", async () => {
    expect(parse("add_stair", { layout: "p/s0", kind: "stair", reaches: "p/d1", at: { x: 1, y: 1 } }).success).toBe(true);
    expect(parse("add_stair", { layout: "p/s0", kind: "stair", deck: "p/d1", at: { x: 1, y: 1 } }).success).toBe(false);
    const { tools } = await house();
    const deck = summary(await tools.addDeck({ preset: "platform", centre: { x: 4.5, y: 1.6 }, width: 1.6, depth: 0.9 })).result.deck ?? "";
    const placed = summary(await tools.addStair({ layout: "s0", kind: "storageSteps", reaches: deck, at: { x: 4.5, y: 1.15 } }));
    expect(placed.result.object).toBeTruthy();
  });
});

describe("a window to the ceiling is height \"ceiling\", as listed (toolsreview AC-02)", () => {
  it("the schemas take height \"ceiling\" for a window, and no longer toCeiling", () => {
    expect(parse("add_window", { wall: "p/w1", offset: 1, height: "ceiling" }).success).toBe(true);
    expect(parse("set_opening", { opening: "p/w1/o1", height: "ceiling" }).success).toBe(true);
    expect(Object.keys(SCHEMAS.add_window)).not.toContain("toCeiling");
    expect(Object.keys(SCHEMAS.set_opening)).not.toContain("toCeiling");
  });

  it("add_window with height ceiling lists height ceiling; set_opening with a number makes it that tall, its sill kept", async () => {
    const { tools, right } = await house();
    const id = summary(await tools.addWindow({ wall: right, offset: 0.6, width: 1, height: "ceiling" })).result.opening ?? "";
    const listed = async () => summary(await tools.getDrawing()).walls.find((w) => w.id === right)?.openings?.[0];
    expect(await listed()).toMatchObject({ id, height: "ceiling" });
    summary(await tools.setOpening({ opening: id, height: 1.2 }));
    expect(await listed()).toMatchObject({ id, sill: 0.9, height: 1.2 });
    summary(await tools.setOpening({ opening: id, height: "ceiling" }));
    expect(await listed()).toMatchObject({ id, height: "ceiling" });
  });
});

describe("every reply's layout is the bare id (toolsreview AC-02)", () => {
  it("add_layout, copy_layout, place_object and move_object reply the layout's id", async () => {
    const { tools } = await house();
    const added = summary(await tools.addLayout({ name: "Night" }));
    const night = added.layouts[1]?.id ?? "";
    expect(added.result).toEqual({ layout: night });
    const copy = summary(await tools.copyLayout({ layout: night, name: "Copy" }));
    expect(copy.result).toEqual({ layout: copy.layouts[2]?.id });
    const placed = summary(await tools.placeObject({ layout: night, kind: "chair", centre: { x: 1, y: 1.2 } }));
    expect(placed.result).toMatchObject({ layout: night });
    const moved = summary(await tools.moveObject({ layout: night, object: placed.result.object ?? "", centre: { x: 1.5, y: 1.2 } }));
    expect(moved.result).toEqual({ object: placed.result.object, layout: night });
  });
});
