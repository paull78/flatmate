import { isRecord, isWireId } from "@fm/protocol";
import type { Dormer } from "./model";
import { FALLS } from "./roof-shapes";

// The dormer row's shape check (I8, dormers.05): shape only; where it may be and its sizes are I29.

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** Exactly six own keys: an ID, a side named in FALLS and four finite numbers. */
export function parseDormer(v: unknown): Dormer | null {
  if (!isRecord(v) || Object.keys(v).length !== 6) return null;
  const falls = FALLS.find((f) => f === v.falls);
  const { id, at, w, height, pitch } = v;
  if (falls === undefined || !(isWireId(id) && isNumber(at) && isNumber(w) && isNumber(height) && isNumber(pitch))) return null;
  return { id, falls, at, w, height, pitch };
}
