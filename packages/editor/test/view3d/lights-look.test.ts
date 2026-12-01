import { describe, expect, it } from "vitest";
import { execute, unwrap, type Command, type Document } from "@fm/domain";
import { DEFAULT_ANGLES } from "../../src/view3d/camera3d";
import { lookScene3d } from "../../src/view3d/look3d";
import { roomDoc } from "../builders";

// Each light in look's 3D scene (lights step 03 on, AC-06): drawn, from its bottom to its top, its stem up to what is
// over it. roomDoc: 6 × 4, ceiling 2.50. The frozen pictures don't hold the lights (lights.21).

const ok = (doc: Document, ...cmds: Command[]): Document => cmds.reduce((d, c) => unwrap(execute(d, c)).doc, doc);
const place = (kind: string, preset: string): Command => ({ type: "placeObject", deck: null, opId: "p", state: "s0", object: { kind, preset }, at: { x: 3, y: 2 } });
const round3 = (z: number): number => Math.round(z * 1000) / 1000;

/** The lowest and highest z of a placed piece's faces in look's scene. */
function zRange(doc: Document): [number, number] {
  const look = lookScene3d(doc, "s0", DEFAULT_ANGLES);
  if ("refused" in look) throw new Error(look.refused);
  const id = Object.keys(doc.placements)[0] ?? "";
  const zs = look.faces.filter((f) => f.owner === `piece/${id}`).flatMap((f) => f.points.map((p) => p.z));
  if (zs.length === 0) throw new Error("not drawn");
  return [round3(Math.min(...zs)), round3(Math.max(...zs))];
}

describe("the lights in look's 3D scene", () => {
  it.each([
    ["ceilingLight", "Flush", 2.38, 2.5],
    ["ceilingLight", "Large", 2.38, 2.5],
    ["globePendant", "Globe", 1.7, 2.5],
    ["domePendant", "Small dome", 1.8, 2.5],
    ["linearPendant", "120", 1.7, 2.5],
    ["trackLight", "120", 2.35, 2.5],
    ["ceilingFan", "Standard", 2.1, 2.5],
    ["ceilingFan", "Low profile", 2.25, 2.5],
    ["wallLight", "Wall light", 1.7, 1.92],
    ["candleSconce", "Double", 1.6, 1.95],
    ["floorLamp", "Standard", 0, 1.6],
    ["tripodLamp", "Tripod", 0, 1.55],
  ])("%s %s spans %s–%s", (kind, preset, bottom, top) => {
    expect(zRange(ok(roomDoc(), place(kind, preset)))).toEqual([bottom, top]);
  });
});
