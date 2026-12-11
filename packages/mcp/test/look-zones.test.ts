import { afterEach, describe, expect, it } from "vitest";
import type { Region } from "../src/drawing";
import type { EditorSession } from "../src/session";
import { createTools, type DrawingTools, type LookReply } from "../src/tools";
import { TestServer, ok } from "./harness";
import { pngPixels } from "./pictures";

// look draws blocked zones as the app does (toolsreview AC-07): each blocked use zone or door swing in amber with its
// outline, and its "!" mark; guards' marks stay the app's. A look with nothing blocked is unchanged (look-pieces.test).

const sessions: EditorSession[] = [];
afterEach(() => {
  for (const s of sessions.splice(0)) s.close();
});

const REGION: Region = { min: { x: -0.5, y: -0.5 }, max: { x: 6.5, y: 4.5 } };

function png(r: LookReply): Uint8Array {
  if (!("png" in r)) throw new Error(r.text);
  return r.png;
}

/** Pixels of the mark's full amber disc (#f59e0b), and of any amber at all (the zone's tint over white included). */
function amber(picture: Uint8Array): { mark: number; tint: number } {
  const { pixels } = pngPixels(picture);
  let mark = 0;
  let tint = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [pixels[i] ?? 0, pixels[i + 1] ?? 0, pixels[i + 2] ?? 0];
    if (Math.abs(r - 0xf5) < 6 && Math.abs(g - 0x9e) < 6 && Math.abs(b - 0x0b) < 12) mark += 1;
    if (r > 200 && g > 150 && g < 235 && b < 200 && r - b > 50) tint += 1;
  }
  return { mark, tint };
}

async function room(): Promise<DrawingTools> {
  const server = new TestServer();
  const claude = server.join("Claude").session;
  sessions.push(claude);
  const tools = createTools(claude);
  ok(await tools.createProject({ name: "Zones" }));
  ok(await tools.drawRoom({ corner: { x: 0, y: 0 }, width: 6, depth: 4 }));
  return tools;
}

describe("look draws blocked zones (toolsreview AC-07)", () => {
  it("the plan look draws a blocked zone in amber with its mark", async () => {
    const tools = await room();
    ok(await tools.placeObject({ layout: "s0", kind: "wardrobe", centre: { x: 3, y: 3.6 } }));
    const before = amber(png(await tools.look({ region: REGION })));
    ok(await tools.placeObject({ layout: "s0", kind: "armchair", centre: { x: 3, y: 2.9 } }));
    const listed = JSON.parse(ok(await tools.getDrawing({})));
    expect(JSON.stringify(listed)).toMatch(/blocked/);
    const after = amber(png(await tools.look({ region: REGION })));
    expect(before).toEqual({ mark: 0, tint: 0 });
    expect(after.tint).toBeGreaterThan(200);
    expect(after.mark).toBeGreaterThan(50);
  });
});
