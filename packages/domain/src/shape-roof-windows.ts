import { isRecord, isWireId } from "@fm/protocol";
import type { Point } from "@fm/protocol";
import type { RoofWindow } from "./model";
import { FALLS } from "./roof-shapes";

// The roof window row's shape check (I8, roofwin.03): shape only; where it may be and its sizes are I28.

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Two own keys, both finite numbers: so exactly x and y. */
function parsePoint(v: unknown): Point | null {
  if (!isRecord(v) || Object.keys(v).length !== 2) return null;
  const { x, y } = v;
  return isNumber(x) && isNumber(y) ? { x, y } : null;
}

/**
 * Four own keys, plus `falls` naming a side and `type` "balcony" when present, each passing its own check: so exactly
 * these. Plain is no `type` key, never `type: "plain"` (balconywin.04). A shape check only: whether the slope is still
 * under the window is I28.
 */
export function parseRoofWindow(v: unknown): RoofWindow | null {
  if (!isRecord(v)) return null;
  const falls = FALLS.find((f) => f === v.falls);
  const balcony = v.type === "balcony";
  const keys = 4 + (falls === undefined ? 0 : 1) + (balcony ? 1 : 0);
  if (Object.keys(v).length !== keys) return null;
  const { id, w, l } = v;
  const at = parsePoint(v.at);
  if (!(isWireId(id) && at && isNumber(w) && isNumber(l))) return null;
  const row: RoofWindow = { id, at, w, l, ...(falls === undefined ? {} : { falls }) };
  return balcony ? { ...row, type: "balcony" } : row;
}
