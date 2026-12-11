import { MESSAGES } from "../errors";
import { lowerable } from "../lowering";
import { isElevation, isObjectHeight, kindConfigs, kindOf, type OrCeiling } from "../kinds";
import { roundMm } from "../queries/footprints";

/**
 * A new piece's given height and elevation, into every configuration's (in place): a piece lowered to fit (clarity.06)
 * takes its height over a preset's, keeping the elevation; one dropped to fit (fitlower.02) takes its elevation, keeping
 * the height. Each only for a kind that may be lowered (a stair from below's height is its guard's, atticstair.27). The
 * refusal's words, or null.
 */
export function givenHeights(kindId: string, sizes: { h: Record<string, number>; z: Record<string, OrCeiling> }, given: { h?: number; z?: number } | undefined): string | null {
  if (given?.h !== undefined) {
    const h = roundMm(given.h);
    if (!lowerable(kindId) && kindOf(kindId)?.fromBelow === null) return MESSAGES.fixedHeight;
    if (!isObjectHeight(h)) return MESSAGES.objectHeight;
    for (const c of kindConfigs(kindId)) sizes.h[c.id] = h;
  }
  if (given?.z !== undefined) {
    if (!lowerable(kindId)) return MESSAGES.fixedElevation;
    const z = roundMm(given.z);
    if (!isElevation(z)) return MESSAGES.elevation;
    for (const c of kindConfigs(kindId)) sizes.z[c.id] = z;
  }
  return null;
}
