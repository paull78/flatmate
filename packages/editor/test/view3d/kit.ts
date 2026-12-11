// Fixtures shared by the 3D tests: the one piece of a drawing, flat faces, openings at a head height, the north wall.
import { CEILING_ID, emptyDocument, rectangleRoom, type Ceiling, type Document } from "@fm/domain";
import { wallBetween, withCommands } from "../builders";
import { view3dItems } from "../../src/view3d/items";
import type { Face3d, PieceItem, WallItem } from "../../src/view3d/types";

/** The drawing's one piece in s0; throws if there is none. */
export const pieceItem = (doc: Document): PieceItem => {
  const item = view3dItems(doc, "s0").find((i): i is PieceItem => i.item === "piece");
  if (!item) throw new Error("no piece");
  return item;
};

/** The drawing's one stair in s0, without its handrails. */
export const stairBody = (doc: Document): PieceItem => {
  const item = view3dItems(doc, "s0").find((i): i is PieceItem => i.item === "piece");
  if (!item) throw new Error("no piece");
  const body = { ...item };
  delete body.handrails;
  return body;
};

/** Whether a face is level. */
export const flatFace = (f: Face3d): boolean => f.points.every((p) => Math.abs(p.z - (f.points[0]?.z ?? 0)) < 1e-9);

/** Every opening's head set to `head`. */
export const withHeads = (doc: Document, head: number): Document => ({ ...doc, openings: Object.fromEntries(Object.entries(doc.openings).map(([id, o]) => [id, { ...o, head }])) });

/** The sample room's north wall (both ends at y 4). */
export function northWall(doc: Document): string {
  const id = Object.values(doc.walls).find((w) => doc.joints[w.a]?.y === 4 && doc.joints[w.b]?.y === 4)?.id;
  if (id === undefined) throw new Error("no north wall");
  return id;
}

/** The four plant kinds. */
export const PLANTS = ["plant", "palm", "fern", "rosette"] as const;

/** The drawing's pieces in s0. */
export const pieceItems = (doc: Document): PieceItem[] => view3dItems(doc, "s0").filter((i): i is PieceItem => i.item === "piece");

/** The sample room's north wall as a 3D item. */
export function northItem(doc: Document): WallItem {
  const item = view3dItems(doc, "s0").find((i): i is WallItem => i.item === "wall" && i.wall === northWall(doc));
  if (!item) throw new Error("no north wall item");
  return item;
}

/** The document under the given ceiling row. */
export const withRoof = (doc: Document, c: Omit<Ceiling, "id">): Document => ({ ...doc, ceilings: { [CEILING_ID]: { id: CEILING_ID, ...c } } });

/** A 7 × 2.5 m room under 3.05 with a half wall (top 2.03) across it at x 1.5. */
export function partitioned(): Document {
  const shell = withCommands(emptyDocument(), ...rectangleRoom({ x: 0, y: 0 }, 7, 2.5, "s"), { type: "setCeiling", height: 3.05 });
  const doc = withCommands(shell, { type: "addWall", opId: "part", from: { at: { x: 1.5, y: 0 } }, to: { at: { x: 1.5, y: 2.5 } } });
  return withCommands(doc, { type: "setWallTop", wallId: wallBetween(doc, { x: 1.5, y: 0 }, { x: 1.5, y: 2.5 }), top: 2.03 });
}
