import { isRecord } from "@fm/protocol";
import { kindOf } from "./kinds";

/** A stair from below's guard (atticstair.03, .12): one kind for its open sides, each on or off; its height is the object's `h`. */
export type BelowGuard = { kind: "railing" | "glass"; left: boolean; right: boolean; end: boolean }; // LayoutObject's `belowGuard`, spelled out: importing model.ts would close an import cycle

/** A stair from below's tread going (atticstair.07), or null for every other kind and unknown kinds. */
export function fromBelowOf(kind: string): number | null {
  return kindOf(kind)?.fromBelow ?? null;
}

/** Whether a kind stands on the floor only (a wheel well, surroundings.md; a stair from below, atticstair.06). */
export function isFloorOnly(kind: string): boolean {
  const k = kindOf(kind);
  return k !== null && (k.well || k.fromBelow !== null);
}

// A stair from below's guard (spec: atticstair; atticstair.03, .12): one kind for its three open sides, each on or off.

/** A new stair from below's guard: every side on, Railing. */
export const NEW_BELOW_GUARD: BelowGuard = { kind: "railing", left: true, right: true, end: true };
export const BELOW_GUARD_KIND_TEXT = "A Stair from below's guard is railing or glass: switch a side off instead";
export const BELOW_GUARD_SIDES_TEXT = "A Stair from below's sides are left, right and end, each true or false";
export const NOT_BELOW_TEXT = "Only a Stair from below has this guard";
const SIDES = ["left", "right", "end"] as const;

const isBelowKind = (v: unknown): v is BelowGuard["kind"] => v === "railing" || v === "glass";

/** A stored guard: exactly a kind and the three sides. */
export function isBelowGuard(v: unknown): v is BelowGuard {
  return isRecord(v) && Object.keys(v).length === 4 && isBelowKind(v.kind) && SIDES.every((s) => typeof v[s] === "boolean");
}

/** `base` with a kind and side patches applied, or the refusal's text. Unknown keys are refused. */
export function patchedBelowGuard(base: BelowGuard, kind: unknown, sides: unknown): BelowGuard | string {
  if (kind !== undefined && !isBelowKind(kind)) return BELOW_GUARD_KIND_TEXT;
  if (sides !== undefined && (!isRecord(sides) || Object.entries(sides).some(([k, v]) => !SIDES.some((s) => s === k) || typeof v !== "boolean"))) return BELOW_GUARD_SIDES_TEXT;
  const next: BelowGuard = { ...base, ...(kind === undefined ? {} : { kind }) };
  if (isRecord(sides)) for (const s of SIDES) if (typeof sides[s] === "boolean") next[s] = sides[s];
  return next;
}

/** The guard a new object of `kind` starts with (`given`, checked), undefined for another kind, or the refusal's text. */
export function belowGuardFor(kind: string, given: unknown): BelowGuard | undefined | string {
  if (fromBelowOf(kind) === null) return given === undefined ? undefined : NOT_BELOW_TEXT;
  if (given === undefined) return { ...NEW_BELOW_GUARD };
  if (!isRecord(given)) return BELOW_GUARD_SIDES_TEXT;
  const { kind: k, ...sides } = given;
  return patchedBelowGuard(NEW_BELOW_GUARD, k, sides);
}
