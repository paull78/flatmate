import { kindOf } from "./kinds";

// A piece's colour (colours.02, .11): one optional `#rrggbb` on the object, lower case so two clients' rows can't
// differ, taken only by a kind whose row names a material. The selection blue is the editor's rule (colours.10).

/** Whether `v` is a stored colour: `#rrggbb`, lower case. */
export const isPieceColour = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/.test(v);

/** Why a piece of `kind` can't take `colour`, or null when it can. */
export function colourRefusal(kind: string, colour: unknown): string | null {
  if (!isPieceColour(colour)) return "A colour must be #rrggbb, in lower case";
  const k = kindOf(kind);
  if (!k) return "Unknown kind";
  return k.material === null ? `A ${k.label} takes no colour` : null;
}

/** A copy of `object` without a colour. */
export function withoutColour<T extends { colour?: string }>(object: T): T {
  const next = { ...object };
  delete next.colour;
  return next;
}
