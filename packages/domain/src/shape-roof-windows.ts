import { isRecord, isWireId } from "@fm/protocol";
import type { Point } from "@fm/protocol";
import type { RoofWindow } from "./model";

// The roof window row's shape check (I8, roofwin.03): shape only; where it may be and its sizes are I28.

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Two own keys, both finite numbers: so exactly x and y. */
function parsePoint(v: unknown): Point | null {
  if (!isRecord(v) || Object.keys(v).length !== 2) return null;
  const { x, y } = v;
  return isNumber(x) && isNumber(y) ? { x, y } : null;
}

/** Four own keys, each passing its own check, means exactly these four. */
export function parseRoofWindow(v: unknown): RoofWindow | null {
  if (!isRecord(v) || Object.keys(v).length !== 4) return null;
  const { id, w, l } = v;
  const at = parsePoint(v.at);
  return isWireId(id) && at && isNumber(w) && isNumber(l) ? { id, at, w, l } : null;
}
