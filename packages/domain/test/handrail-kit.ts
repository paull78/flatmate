import { rectangleRoom, type Command, type Document, type LayoutObject } from "../src";
import { LOFT, build } from "./helpers";

// The handrail tests' room: an 8 × 6 m room with a 3.05 ceiling and a 2 × 3 m loft, a stair placed onto its edge.

export const STAIR = "ps/s0/o0";

export const room = (...more: Command[]): Document => build(
  ...rectangleRoom({ x: 0, y: 0 }, 8, 6, "c"), { type: "setCeiling", height: 3.05 },
  { type: "addDeck", opId: "l", preset: "loft", at: { x: 1.1, y: 3 }, w: 2, d: 3 },
  ...more,
);

export const place = (kind = "stair", shape: "straight" | "l-right" = "straight"): Command => ({ type: "placeStair", opId: "ps", state: "s0", kind, surface: null, deck: LOFT, at: { x: 2.1, y: 3 }, shape });

export const object = (doc: Document, id = STAIR): LayoutObject => {
  const o = doc.objects[id];
  if (!o) throw new Error(`no ${id}`);
  return o;
};

export const free: Command = { type: "placeObject", opId: "f", state: "s0", object: { kind: "stair", size: { w: 0.9, d: 2 } }, at: { x: 6, y: 5.8 }, rotation: 0, deck: null };
