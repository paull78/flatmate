import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { SCHEMAS } from "../src/schemas";
import { createMcpServer } from "../src/server";
import { createTools } from "../src/tools";
import { TestServer } from "./harness";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const c of cleanups.splice(0)) await c();
});

async function connect(): Promise<Client> {
  const session = new TestServer().join("Claude").session;
  const mcp = createMcpServer(createTools(session));
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0.0.0" });
  await Promise.all([mcp.connect(serverSide), client.connect(clientSide)]);
  cleanups.push(async () => {
    await client.close();
    await mcp.close();
    session.close();
  });
  return client;
}
function textOf(r: Awaited<ReturnType<Client["callTool"]>>): string {
  const items = Array.isArray(r.content) ? r.content : [];
  const first: unknown = items[0];
  return typeof first === "object" && first !== null && "text" in first && typeof first.text === "string" ? first.text : "";
}
async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const r = await client.callTool({ name, arguments: args });
  return { text: textOf(r), isError: r.isError === true };
}

const covered: string[] = [];

// A missing id, in every argument that takes one, reads "No X has the id Y", checked by the tool before the domain,
// whose own wording ("Wall not found") never reaches Claude (toolsreview AC-04, toolsreview.04). The arguments come
// from the schemas: a test below checks this table names every id argument there is.

describe("every id-taking tool refuses a missing id by name (toolsreview AC-04)", () => {
  it("one row per id argument", async () => {
    const c = await connect();
    const j = async (name: string, args: Record<string, unknown>) => {
      const r = await call(c, name, args);
      if (r.isError) throw new Error(`${name}: ${r.text}`);
      return JSON.parse(r.text);
    };
    await j("create_project", { name: "Refusals" });
    const room = await j("draw_room", { corner: { x: 0, y: 0 }, width: 6, depth: 4 });
    const wall: string = room.result.walls[0];
    await j("set_ceiling", { height: 3.05 });
    const deck: string = (await j("add_deck", { preset: "loft", centre: { x: 1.5, y: 2 }, width: 2.5, depth: 3.5 })).result.deck;
    const desk: string = (await j("place_object", { layout: "s0", kind: "desk", centre: { x: 4.5, y: 0.6 } })).result.object;
    const column: string = (await j("add_column", { centre: { x: 4.5, y: 3 }, width: 0.3, depth: 0.3 })).result.column;
    const sheet: string = (await j("add_sheet", { kind: "report", title: "Report", text: "Words" })).result.sheet;
    const M = "zz/q9";
    const rows: [string, Record<string, unknown>, string][] = [
      ["add_wall", { a: { x: 3, y: 1 }, b: { x: 3, y: 2 }, on: M }, "No deck has the id zz/q9"],
      ["add_walls", { walls: [{ a: { x: 3, y: 1 }, b: { x: 3, y: 2 }, on: M }] }, "No deck has the id zz/q9"],
      ["set_wall_length", { wall: M, length: 2 }, "No wall has the id zz/q9"],
      ["set_wall_thickness", { wall: M, thickness: 0.2 }, "No wall has the id zz/q9"],
      ["set_wall_top", { wall: M, top: 1 }, "No wall has the id zz/q9"],
      ["move_joint", { joint: M, to: { x: 1, y: 1 } }, "No joint has the id zz/q9"],
      ["straighten_wall", { wall: M }, "No wall has the id zz/q9"],
      ["split_wall", { wall: M, offset: 1 }, "No wall has the id zz/q9"],
      ["move_walls", { walls: [M], by: { x: 0.1, y: 0 } }, "No wall has the id zz/q9"],
      ["move_walls", { walls: [wall], objects: [M], layout: "s0", by: { x: 0.1, y: 0 } }, "No object has the id zz/q9"],
      ["move_walls", { walls: [wall], objects: [desk], layout: M, by: { x: 0.1, y: 0 } }, "No layout has the id zz/q9"],
      ["rename", { id: M, name: "X" }, "No room label, layout or piece has the id zz/q9"],
      ["set_finish", { label: M, motif: "none" }, "No room label has the id zz/q9"],
      ["set_finish", { deck: M, motif: "none" }, "No deck has the id zz/q9"],
      ["set_finish", { wall: M, side: "left", motif: "none" }, "No wall has the id zz/q9"],
      ["set_finish", { wallsOf: M, motif: "none" }, "No room label has the id zz/q9"],
      ["add_sheet", { kind: "section", title: "S", section: M }, "No section has the id zz/q9"],
      ["add_sheet", { kind: "plan", title: "P", after: M }, "No sheet has the id zz/q9"],
      ["set_sheet", { sheet: M }, "No sheet has the id zz/q9"],
      ["set_sheet", { sheet, section: M }, "No section has the id zz/q9"],
      ["delete_sheet", { sheet: M }, "No sheet has the id zz/q9"],
      ["move_sheet", { sheet: M, index: 0 }, "No sheet has the id zz/q9"],
      ["read_report", { sheet: M }, "No sheet has the id zz/q9"],
      ["delete", { ids: [M] }, "No wall, column, joint, room label, opening, dimension, deck, hole, piece, section, named area, roof window, dormer or layout has the id zz/q9"],
      ["delete", { ids: [desk], layout: M }, "No layout has the id zz/q9"],
      ["set_deck", { deck: M, top: 2 }, "No deck has the id zz/q9"],
      ["add_hole", { deck: M, centre: { x: 1, y: 1 }, width: 0.5, depth: 0.5 }, "No deck has the id zz/q9"],
      ["set_hole", { hole: M, width: 0.5 }, "No hole has the id zz/q9"],
      ["set_roof_window", { roofWindow: M, width: 0.6 }, "No roof window has the id zz/q9"],
      ["set_dormer", { dormer: M, width: 1.2 }, "No dormer has the id zz/q9"],
      ["set_area", { area: M, name: "X" }, "No named area has the id zz/q9"],
      ["add_column", { centre: { x: 3, y: 1 }, width: 0.2, depth: 0.2, on: M }, "No deck has the id zz/q9"],
      ["add_column", { centre: { x: 3, y: 1 }, width: 0.2, depth: 0.2, top: M }, "No deck has the id zz/q9"],
      ["set_column", { column: M, width: 0.3 }, "No column has the id zz/q9"],
      ["set_column", { column, top: M }, "No deck has the id zz/q9"],
      ["set_column", { column: wall, width: 0.3 }, `No column has the id ${wall}`],
      ["place_object", { layout: M, kind: "desk", centre: { x: 4.5, y: 2 } }, "No layout has the id zz/q9"],
      ["place_object", { layout: "s0", kind: "desk", centre: { x: 4.5, y: 2 }, on: M }, "No deck has the id zz/q9"],
      ["place_object", { layout: "s0", kind: "stair", centre: { x: 4.5, y: 2 }, reaches: M }, "No deck has the id zz/q9"],
      ["move_object", { layout: M, object: desk, centre: { x: 4.5, y: 2 } }, "No layout has the id zz/q9"],
      ["move_object", { layout: "s0", object: M, centre: { x: 4.5, y: 2 } }, "No object has the id zz/q9"],
      ["move_object", { layout: "s0", objects: [M], turn: 90 }, "No object has the id zz/q9"],
      ["move_object", { layout: "s0", object: desk, on: M }, "No deck has the id zz/q9"],
      ["move_object", { layout: "s0", object: desk, reaches: M }, "No deck has the id zz/q9"],
      ["add_stair", { layout: M, kind: "stair", reaches: deck, at: { x: 2.75, y: 2 } }, "No layout has the id zz/q9"],
      ["add_stair", { layout: "s0", kind: "stair", reaches: M, at: { x: 2.75, y: 2 } }, "No deck has the id zz/q9"],
      ["set_configuration", { layout: M, object: desk, config: "standard" }, "No layout has the id zz/q9"],
      ["set_configuration", { layout: "s0", object: M, config: "standard" }, "No object has the id zz/q9"],
      ["set_stair", { object: M, handrail: "none" }, "No object has the id zz/q9"],
      ["set_size", { object: M, width: 1 }, "No object has the id zz/q9"],
      ["set_zones", { layout: M, object: desk, front: false }, "No layout has the id zz/q9"],
      ["set_zones", { layout: "s0", object: M, front: false }, "No object has the id zz/q9"],
      ["set_options", { object: M, computer: true }, "No object has the id zz/q9"],
      ["place_set", { layout: M, set: "bedAndNightstands", centre: { x: 4, y: 2 } }, "No layout has the id zz/q9"],
      ["set_stair_below", { object: M, sides: { left: false } }, "No object has the id zz/q9"],
      ["set_colour", { objects: [M], colour: null }, "No object has the id zz/q9"],
      ["break_apart", { object: M }, "No object has the id zz/q9"],
      ["add_door", { wall: M, offset: 1 }, "No wall has the id zz/q9"],
      ["add_window", { wall: M, offset: 1 }, "No wall has the id zz/q9"],
      ["set_opening", { opening: M, width: 1 }, "No opening has the id zz/q9"],
      ["copy_layout", { layout: M, name: "X" }, "No layout has the id zz/q9"],
      ["look", { layout: M }, "No layout has the id zz/q9"],
      ["look", { view: "section", section: M }, "No section has the id zz/q9"],
      ["open_project", { id: M }, "No project has the id zz/q9"],
    ];
    for (const [name, args, text] of rows) expect(await call(c, name, args), `${name} ${JSON.stringify(args)}`).toEqual({ text, isError: true });
    covered.push(...rows.map(([name, args]) => `${name}.${Object.keys(args).find((k) => JSON.stringify(args[k]).includes("zz/q9")) ?? "column"}`)); // the one row without zz/q9 passes a wall as set_column's column
  });

  it("the table names every id argument the schemas have", () => {
    const want: string[] = [];
    for (const [tool, shape] of Object.entries(SCHEMAS)) {
      for (const [k, v] of Object.entries<z.ZodType>(shape)) {
        const one = (x: unknown) => v.safeParse(x).success;
        if ((one("zz/q9") && !one("has space")) || (one(["zz/q9"]) && !one(["has space"]))) want.push(`${tool}.${k}`);
      }
    }
    want.push("add_walls.walls"); // each wall's on, nested in the list
    expect(new Set(covered)).toEqual(new Set(want));
  });
});

describe("one wording per refusal (toolsreview AC-04)", () => {
  it("set_column refuses a wall's id as no column", () => {
    // in the table above: set_column with a wall's id reads "No column has the id …"
    expect(covered).toContain("set_column.column");
  });

  it("place_object of a stair with everyLayout false says An before a vowel", async () => {
    const c = await connect();
    await call(c, "create_project", { name: "Articles" });
    await call(c, "draw_room", { corner: { x: 0, y: 0 }, width: 6, depth: 4 });
    expect(await call(c, "place_object", { layout: "s0", kind: "openStair", centre: { x: 3, y: 2 }, everyLayout: false })).toEqual({
      text: "An open stair stands in every layout: place it without everyLayout false",
      isError: true,
    });
  });

  it("place_object with one of width and depth reads as set_size does", async () => {
    const c = await connect();
    await call(c, "create_project", { name: "Sizes" });
    await call(c, "draw_room", { corner: { x: 0, y: 0 }, width: 6, depth: 4 });
    for (const size of [{ width: 1 }, { depth: 1 }]) {
      expect(await call(c, "place_object", { layout: "s0", kind: "desk", centre: { x: 3, y: 2 }, ...size })).toEqual({ text: "Pass both width and depth", isError: true });
    }
  });

  it("refusal texts in the tools start with a capital and end without a full stop", () => {
    const dir = fileURLToPath(new URL("../src/", import.meta.url));
    const bad: string[] = [];
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".ts"))) {
      const text = readFileSync(join(dir, file), "utf8");
      for (const m of text.matchAll(/\bfail\((["`])((?:\\.|(?!\1).)*)\1/g)) {
        const said = m[2] ?? "";
        if (!/^([A-Z]|\$\{)/.test(said) || /\.$/.test(said)) bad.push(`${file}: ${said}`);
      }
    }
    expect(bad).toEqual([]);
  });
});
