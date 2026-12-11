import { afterEach, describe, expect, it } from "vitest";
import { COLOUR_TOO_CLOSE, PIECE_SWATCHES } from "@fm/editor";
import type { DrawingSummary } from "../src/drawing";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type Reply } from "../src/tools";
import { TestServer, withListings, replyJson, listed } from "./harness";

// set_colour and place_object's colour (spec: colours, AC-04, AC-07, AC-02; colours.09, .10): Claude colours pieces by
// a swatch name of their material or a hex, through the editor's colourCommand, and get_drawing lists the hex and the
// swatch's name. A 4 × 5 room: a sofa, a coffee table and a washbasin.

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

type Edited = DrawingSummary & { result: { object?: string; objects?: string[] } };
const summary = (r: Reply): Edited => replyJson(r);
const NAVY = PIECE_SWATCHES.fabric.find((s) => s.name === "Navy")?.colour ?? "";

async function room(): Promise<{ tools: DrawingTools; alice: EditorSession; sofa: string; table: string; basin: string }> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  const alice = server.join("Alice").session;
  sessions.push(claude, alice);
  const tools = withListings(createTools(claude));
  const created = summary(await tools.createProject({ name: "Studio" }));
  expect((await alice.openProject(created.project.id)).ok).toBe(true);
  summary(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 4, depth: 5 }));
  const placed = async (kind: string, x: number, y: number) => summary(await tools.placeObject({ layout: "s0", kind, centre: { x, y } })).result.object ?? "";
  return { tools, alice, sofa: await placed("sofa", 2, 4.4), table: await placed("coffeeTable", 2, 3), basin: await placed("washbasin", 0.5, 0.5) };
}

describe("set_colour (AC-04)", () => {
  it("set_colour \"Navy\" on a sofa lists colour #…, swatch Navy in get_drawing; null removes both", async () => {
    const { tools, alice, sofa } = await room();
    expect(listed(summary(await tools.getDrawing()), sofa)).not.toHaveProperty("colour");
    const navy = summary(await tools.setColour({ objects: [sofa], colour: "Navy" }));
    expect(navy.result).toEqual({ objects: [sofa] });
    expect(listed(summary(await tools.getDrawing()), sofa)).toMatchObject({ colour: NAVY, swatch: "Navy" });
    await expect.poll(() => alice.drawing()?.objects[sofa]?.colour).toBe(NAVY); // the other client sees it
    const custom = summary(await tools.setColour({ objects: [sofa], colour: "#123456" }));
    expect(listed(custom, sofa)).toMatchObject({ colour: "#123456" });
    expect(listed(custom, sofa)).not.toHaveProperty("swatch");
    const cleared = summary(await tools.setColour({ objects: [sofa], colour: null }));
    expect(listed(cleared, sofa)).not.toHaveProperty("colour");
    expect(listed(cleared, sofa)).not.toHaveProperty("swatch");
  });

  it("place_object with colour \"#123456\" places it coloured", async () => {
    const { tools } = await room();
    const placed = summary(await tools.placeObject({ layout: "s0", kind: "armchair", centre: { x: 3.4, y: 1 }, colour: "#123456" }));
    expect(listed(placed, placed.result.object ?? "")).toMatchObject({ colour: "#123456" });
    const named = summary(await tools.placeObject({ layout: "s0", kind: "armchair", centre: { x: 3.4, y: 2.2 }, colour: "Sage" }));
    expect(listed(named, named.result.object ?? "")).toMatchObject({ swatch: "Sage" });
  });

  it("set_colour refuses the selection blue, a basin, and \"Walnut\" for a sofa, with the editor's reasons; nothing changes", async () => {
    const { tools, sofa, basin } = await room();
    const before = await tools.getDrawing();
    expect((await tools.setColour({ objects: [sofa], colour: "#c7d7f5" })).text).toContain(COLOUR_TOO_CLOSE);
    expect((await tools.setColour({ objects: [basin], colour: "#123456" })).text).toContain("A Washbasin takes no colour");
    expect((await tools.setColour({ objects: [sofa], colour: "Walnut" })).text).toContain("\"Walnut\" is not a fabric swatch: White, Oat, Light grey");
    expect((await tools.setColour({ objects: ["nope"], colour: "Navy" })).text).toContain("nope");
    expect((await tools.placeObject({ layout: "s0", kind: "toilet", centre: { x: 3.5, y: 0.5 }, colour: "#123456" })).text).toContain("A Toilet takes no colour");
    expect((await tools.getDrawing()).text).toBe(before.text);
  });

  it("set_colour on two pieces is one edit", async () => {
    const { tools, alice, sofa, table } = await room();
    const both = summary(await tools.setColour({ objects: [sofa, table], colour: "#6b4a2b" }));
    expect(both.result).toEqual({ objects: [sofa, table] });
    expect([listed(both, sofa), listed(both, table)]).toMatchObject([{ colour: "#6b4a2b" }, { colour: "#6b4a2b" }]);
    await expect.poll(() => [alice.drawing()?.objects[sofa]?.colour, alice.drawing()?.objects[table]?.colour]).toEqual(["#6b4a2b", "#6b4a2b"]);
  });
});
