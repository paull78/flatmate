// The handrail tests' stair: placed onto loft "l/k0"'s edge, straight or turning right.
import type { Command } from "@fm/domain";

export const LOFT = "l/k0";

export const place = (kind = "stair", shape: "straight" | "l-right" = "straight"): Command => ({ type: "placeStair", opId: "ps", state: "s0", kind, surface: null, deck: LOFT, at: { x: 2.1, y: 3 }, shape });
