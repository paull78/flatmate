import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import type { DrawingSummary } from "../src/drawing";
import { SCHEMAS } from "../src/schemas";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings, replyJson } from "./harness";

// Wall ids in replies, and the bounds the schemas were missing (toolsreview AC-03): every tool that draws walls says
// which, in order, so Claude needn't read the drawing back to find them; split_wall names both halves.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Edited = DrawingSummary & { result: { walls?: string[]; wall?: string } };
const summary = (r: Reply): Edited => replyJson(r);
const parse = <K extends keyof typeof SCHEMAS>(tool: K, input: unknown) => z.object(SCHEMAS[tool]).safeParse(input);

async function project(): Promise<DrawingTools> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  summary(await tools.createProject({ name: "Walls" }));
  return tools;
}

/** A wall's ends as [x, y] pairs, as get_drawing lists them. */
const ends = (s: DrawingSummary, id: string | undefined) => {
  const w = s.walls.find((x) => x.id === id);
  return w ? [w.from, w.to] : null;
};

describe("wall ids in replies (toolsreview AC-03)", () => {
  it("draw_room replies its four walls' ids in order from the corner", async () => {
    const tools = await project();
    const s = summary(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 4, depth: 3 }));
    expect(s.result.walls).toHaveLength(4);
    expect((s.result.walls ?? []).map((id) => ends(s, id))).toEqual([
      [[0, 0], [4, 0]],
      [[4, 0], [4, 3]],
      [[4, 3], [0, 3]],
      [[0, 3], [0, 0]],
    ]);
  });

  it("add_wall replies its id", async () => {
    const tools = await project();
    const s = summary(await tools.addWall({ a: { x: 0, y: 0 }, b: { x: 3, y: 0 } }));
    expect(s.result.walls).toHaveLength(1);
    expect(ends(s, s.result.walls?.[0])).toEqual([[0, 0], [3, 0]]);
  });

  it("add_walls replies each id in input order", async () => {
    const tools = await project();
    const walls = [
      { a: { x: 0, y: 0 }, b: { x: 3, y: 0 } },
      { a: { x: 3, y: 0 }, b: { x: 3, y: 2 } },
      { a: { x: 3, y: 2 }, b: { x: 0, y: 2 } },
    ];
    const s = summary(await tools.addWalls({ walls }));
    expect((s.result.walls ?? []).map((id) => ends(s, id))).toEqual([
      [[0, 0], [3, 0]],
      [[3, 0], [3, 2]],
      [[3, 2], [0, 2]],
    ]);
  });

  it("split_wall replies both halves, the one from joint a first", async () => {
    const tools = await project();
    const room = summary(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 4, depth: 3 }));
    const bottom = room.result.walls?.[0] ?? "";
    const s = summary(await tools.splitWall({ wall: bottom, offset: 1.5 }));
    expect(s.result.walls).toHaveLength(2);
    expect(s.result.walls?.[0]).toBe(bottom);
    const [first, second] = (s.result.walls ?? []).map((id) => ends(s, id));
    expect(first?.[0]).toEqual([0, 0]);
    expect(second?.[1]).toEqual([4, 0]);
    expect(first?.[1]).toEqual(second?.[0]);
  });
});

describe("bounds (toolsreview AC-03)", () => {
  it("set_colour takes up to 50 objects and refuses 51", () => {
    const ids = (n: number) => Array.from({ length: n }, (_, i) => `p/o${i}`);
    expect(parse("set_colour", { objects: ids(50), colour: "#aabbcc" }).success).toBe(true);
    expect(parse("set_colour", { objects: ids(51), colour: "#aabbcc" }).success).toBe(false);
  });

  it("colour strings are bounded like names", () => {
    const long = "x".repeat(201);
    expect(parse("set_colour", { objects: ["p/o0"], colour: long }).success).toBe(false);
    expect(parse("place_object", { layout: "s0", kind: "desk", centre: { x: 1, y: 1 }, colour: long }).success).toBe(false);
    expect(parse("set_finish", { label: "l1", colour: long }).success).toBe(false);
  });

  it("place_set refuses an unknown set at the schema", () => {
    expect(parse("place_set", { set: "nope", layout: "s0", centre: { x: 1, y: 1 } }).success).toBe(false);
  });

  it("set_finish refuses a fractional angle", () => {
    expect(parse("set_finish", { label: "l1", motif: "none", angle: 30 }).success).toBe(true);
    expect(parse("set_finish", { label: "l1", motif: "none", angle: 30.5 }).success).toBe(false);
  });
});
