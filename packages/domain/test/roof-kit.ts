import { CEILING_ID, type Ceiling, type Document, type Dormer, type Wall } from "../src/model";
import type { Falls } from "../src/roof";
import { rectDoc } from "./helpers";

// Roofs for the roof tests: a ceiling row set directly, a wall's top, the long low house they stand on (roofs, attic).

export const roofed = (doc: Document, c: Omit<Ceiling, "id">): Document => ({ ...doc, ceilings: { [CEILING_ID]: { id: CEILING_ID, ...c } } });

export const withCeiling = (doc: Document, height: number): Document => ({ ...doc, ceilings: { [CEILING_ID]: { id: CEILING_ID, height } } });

export const withTop = (doc: Document, wallId: string, top: Wall["top"]): Document => {
  const w = doc.walls[wallId];
  if (!w) throw new Error(`unknown wall ${wallId}`);
  return { ...doc, walls: { ...doc.walls, [wallId]: { ...w, top } } };
};

export const house = (): Document => rectDoc(0.1, 0.1, 5.9, 2.45);

export const shed = (falls: Falls = "-y", pitch = 30): Document => roofed(house(), { height: 2.4, shape: "shed", pitch, falls, overhang: 0.3 });

export const gable = (falls: Falls = "-y", pitch = 35): Document => roofed(house(), { height: 2.3, shape: "gable", pitch, falls, overhang: 0.3 });

export const cos = (deg: number): number => Math.cos((deg * Math.PI) / 180);

/** The dormers' attic (dormers AC-01): walls' box 0..8 × 0..6, a gable at eave 0.80 and 45° falling −y and +y, ridge 3.80 at y 3. */
export const attic = (): Document => roofed(rectDoc(0.1, 0.1, 7.9, 5.9), { height: 0.8, shape: "gable", pitch: 45, falls: "-y", overhang: 0.3 });

/** AC-01's dormer: on the lower slope, front centred at x 4, 2.00 wide, front 2.20, pitch 5°. */
export const DORMER: Dormer = { id: "d/m0", falls: "-y", at: 4, w: 2, height: 2.2, pitch: 5 };
export const withDormers = (doc: Document, ...rows: Dormer[]): Document => ({ ...doc, dormers: Object.fromEntries(rows.map((r) => [r.id, r])) });
