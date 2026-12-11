import { afterEach, describe, expect, it } from "vitest";
import type { DrawingSummary } from "../src/drawing";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings, replyJson } from "./harness";

// Claude's heights (AC-09; sills.08): add_door takes a height, add_window a sill and a height, a new
// set_opening changes a placed opening and keeps its id, and get_drawing lists each opening's sill and height (a door
// its height only).

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Edited = DrawingSummary & { result: { opening?: string } };
const summary = (r: Reply): Edited => replyJson(r);

/** A 4 × 5 room at (0, 0) under a 3.05 ceiling; `bottom` runs along y 0. */
async function room(): Promise<{ tools: DrawingTools; bottom: string }> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = withListings(createTools(claude));
  summary(await tools.createProject({ name: "Studio" }));
  const s = summary(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 4, depth: 5 }));
  summary(await tools.setCeiling({ height: 3.05 }));
  return { tools, bottom: s.walls.find((w) => w.from[1] === 0 && w.to[1] === 0)?.id ?? "" };
}
const openingsOf = (s: DrawingSummary, wall: string) => s.walls.find((w) => w.id === wall)?.openings ?? [];

describe("heights through MCP (AC-09)", () => {
  it("add_window stacks a window 2.40 to 2.90 over a door, and get_drawing lists both with their heights", async () => {
    const { tools, bottom } = await room();
    summary(await tools.addDoor({ wall: bottom, offset: 1 }));
    const win = summary(await tools.addWindow({ wall: bottom, offset: 1, width: 0.8, sill: 2.4, height: 0.5 }));
    expect(win.result.opening).toBeDefined();
    expect(openingsOf(summary(await tools.getDrawing()), bottom).map((o) => [o.kind, o.sill, o.height]).sort()).toEqual([["swing", undefined, 2.1], ["window", 2.4, 0.5]]);
  });

  it("add_door takes a height", async () => {
    const { tools, bottom } = await room();
    summary(await tools.addDoor({ wall: bottom, offset: 1, height: 1.8 }));
    expect(openingsOf(summary(await tools.getDrawing()), bottom)[0]).toMatchObject({ kind: "swing", height: 1.8 });
  });

  it("set_opening changes the height and the kind and keeps the id; one that doesn't fit is refused and changes nothing", async () => {
    const { tools, bottom } = await room();
    summary(await tools.addDoor({ wall: bottom, offset: 1 }));
    const id = summary(await tools.addWindow({ wall: bottom, offset: 1, width: 0.8, sill: 2.4, height: 0.5 })).result.opening ?? "";
    const set = summary(await tools.setOpening({ opening: id, height: 0.4, kind: "casement" }));
    expect(openingsOf(set, bottom).find((o) => o.id === id)).toMatchObject({ kind: "casement", sill: 2.4, height: 0.4 });
    const refused = await tools.setOpening({ opening: id, height: 0.7 });
    expect(refused.isError).toBe(true);
    expect(refused.text).toMatch(/head at 3\.10 m is less than 0\.10 m under wall \S+'s top at 3\.05 m$/);
    expect(openingsOf(summary(await tools.getDrawing()), bottom).find((o) => o.id === id)).toMatchObject({ sill: 2.4, height: 0.4 });
  });

  it("set_opening on a door changes its height from the floor, and an unknown id is refused", async () => {
    const { tools, bottom } = await room();
    const id = summary(await tools.addDoor({ wall: bottom, offset: 1 })).result.opening ?? "";
    expect(openingsOf(summary(await tools.setOpening({ opening: id, height: 1.9, width: 0.9 })), bottom)[0]).toMatchObject({ height: 1.9, width: 0.9 });
    expect(await tools.setOpening({ opening: "nope", height: 2 })).toEqual({ text: "No opening has the id nope", isError: true });
  });
});

describe("default heights under a slope (attic AC-10)", () => {
  it("add_door and add_window with no heights take them from the lowest ceiling over their span", async () => {
    const server = new TestServer();
    const claude = server.join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    summary(await tools.createProject({ name: "Attic" }));
    const s = summary(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 6, depth: 4 }));
    summary(await tools.setCeiling({ shape: "gable", falls: "lower", height: 2, pitch: 45 }));
    const bottom = s.walls.find((w) => w.from[1] === 0 && w.to[1] === 0)?.id ?? "";
    // The bottom wall is an eave wall: the ceiling is 2.00 at its outer face and 2.20 at its inner one.
    summary(await tools.addDoor({ wall: bottom, offset: 1 }));
    summary(await tools.addWindow({ wall: bottom, offset: 3 }));
    expect(openingsOf(summary(await tools.getDrawing()), bottom).map((o) => [o.kind, o.sill, o.height]).sort()).toEqual([["swing", undefined, 1.9], ["window", 0.9, 1]]);
  });
});

describe("To ceiling through Claude's tools (AC-04, AC-05, AC-09)", () => {
  // A 6 × 4 room under a 45° gable (eaves 2.00, ridge along x at y 2, 4.10): the right wall, x 6, is a gable end. A
  // window over y 1.4 to 2.6 crosses the ridge: its top 3.40 at its ends, 4.00 at the apex.
  async function gableEnd(): Promise<{ tools: DrawingTools; right: string; at: (y0: number, y1: number) => number; bottom: string }> {
    const server = new TestServer();
    const claude = server.join("Claude").session;
    sessions.push(claude);
    const tools = withListings(createTools(claude));
    summary(await tools.createProject({ name: "Gable" }));
    const s = summary(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 6, depth: 4 }));
    summary(await tools.setCeiling({ shape: "gable", falls: "lower", height: 2, pitch: 45 }));
    const wall = s.walls.find((w) => w.from[0] === 6 && w.to[0] === 6);
    const at = (y0: number, y1: number): number => ((wall?.from[1] ?? 0) === 0 ? y0 : 4 - y1);
    return { tools, right: wall?.id ?? "", at, bottom: s.walls.find((w) => w.from[1] === 0 && w.to[1] === 0)?.id ?? "" };
  }
  const listed = async (tools: DrawingTools, wall: string) => openingsOf(summary(await tools.getDrawing()), wall);

  it("add_window with height ceiling lists its height as \"ceiling\" with its lowest and highest top", async () => {
    const { tools, right, at } = await gableEnd();
    summary(await tools.addWindow({ wall: right, offset: at(1.4, 2.6), width: 1.2, height: "ceiling" }));
    expect((await listed(tools, right))[0]).toMatchObject({ kind: "window", sill: 0.9, height: "ceiling", top: { lowest: 3.4, highest: 4 } });
  });

  it("set_opening height ceiling, then a number: the number is its height from the sill kept (toolsreview AC-02)", async () => {
    const { tools, right, at } = await gableEnd();
    const id = summary(await tools.addWindow({ wall: right, offset: at(1.4, 2.6), width: 1.2 })).result.opening ?? "";
    summary(await tools.setOpening({ opening: id, height: "ceiling" }));
    expect((await listed(tools, right))[0]).toMatchObject({ height: "ceiling" });
    summary(await tools.setOpening({ opening: id, height: 2.5 }));
    const off = (await listed(tools, right))[0];
    expect(off).toMatchObject({ sill: 0.9, height: 2.5 });
    expect(off).not.toHaveProperty("top");
  });

  it("height ceiling on a door, or on a casement through add_window, is refused with a reason", async () => {
    const { tools, right, at, bottom } = await gableEnd();
    const door = summary(await tools.addDoor({ wall: bottom, offset: 1 })).result.opening ?? "";
    expect(await tools.setOpening({ opening: door, height: "ceiling" })).toEqual({ text: "A swing door can't follow the ceiling", isError: true });
    expect(await tools.addWindow({ wall: right, offset: at(1.4, 2.6), kind: "casement", width: 0.6, height: "ceiling" })).toEqual({ text: "A casement window can't follow the ceiling", isError: true });
  });

  it("a number on a To ceiling window turns it back to a height, its sill kept (toolsreview AC-02)", async () => {
    const { tools, right, at } = await gableEnd();
    const id = summary(await tools.addWindow({ wall: right, offset: at(1.4, 2.6), width: 1.2, height: "ceiling" })).result.opening ?? "";
    summary(await tools.setOpening({ opening: id, height: 1 }));
    expect((await listed(tools, right))[0]).toMatchObject({ sill: 0.9, height: 1 });
  });

  it("a sill on a To ceiling window keeps it To ceiling", async () => {
    const { tools, right, at } = await gableEnd();
    const id = summary(await tools.addWindow({ wall: right, offset: at(1.4, 2.6), width: 1.2, height: "ceiling" })).result.opening ?? "";
    summary(await tools.setOpening({ opening: id, sill: 1.2 }));
    expect((await listed(tools, right))[0]).toMatchObject({ sill: 1.2, height: "ceiling" });
  });

  it("set_opening with an offset and height ceiling moves it and switches it, not only moves it", async () => {
    const { tools, right, at } = await gableEnd();
    const id = summary(await tools.addWindow({ wall: right, offset: at(1.4, 2.6), width: 1.2 })).result.opening ?? "";
    summary(await tools.setOpening({ opening: id, offset: at(1.3, 2.5), height: "ceiling" }));
    expect((await listed(tools, right))[0]).toMatchObject({ offset: at(1.3, 2.5), height: "ceiling" });
  });

  it("a lower eave that would leave a To ceiling window's end under its sill is refused, and nothing changes (AC-04)", async () => {
    const { tools, right, at } = await gableEnd();
    summary(await tools.addWindow({ wall: right, offset: at(1.4, 2.6), width: 1.2, sill: 3.3, height: "ceiling" }));
    const before = await listed(tools, right);
    const r = await tools.setCeiling({ height: 1 });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/top under the ceiling comes down to \d\.\d\d m at one end, below its sill at 3\.30 m$/);
    expect(await listed(tools, right)).toEqual(before);
  });
});
