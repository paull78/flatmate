import type { Lighting3d } from "./view3d/types";
export type { Lighting3d } from "./view3d/types";

/** Shared starting direction and height for the 3D sun controls. */
export const DEFAULT_SUN_BEARING = 315;
export const DEFAULT_SUN_HEIGHT = 55;
export const SUN_BEARING_MIN = 0;
export const SUN_BEARING_MAX = 360;
export const SUN_HEIGHT_MIN = 5;
export const SUN_HEIGHT_MAX = 90;

export const DEFAULT_LIGHTING_3D: Lighting3d = { shadows: true, roofShadows: false, sunDirection: DEFAULT_SUN_BEARING, sunHeight: DEFAULT_SUN_HEIGHT };
export function mergeLighting3d(current: Lighting3d, patch: Partial<Lighting3d>): Lighting3d {
  const next: Lighting3d = {
    shadows: typeof patch.shadows === "boolean" ? patch.shadows : current.shadows,
    roofShadows: typeof patch.roofShadows === "boolean" ? patch.roofShadows : current.roofShadows,
    sunDirection: typeof patch.sunDirection === "number" && Number.isFinite(patch.sunDirection) && patch.sunDirection >= SUN_BEARING_MIN && patch.sunDirection <= SUN_BEARING_MAX ? patch.sunDirection : current.sunDirection,
    sunHeight: typeof patch.sunHeight === "number" && Number.isFinite(patch.sunHeight) && patch.sunHeight >= SUN_HEIGHT_MIN && patch.sunHeight <= SUN_HEIGHT_MAX ? patch.sunHeight : current.sunHeight,
  };
  if (next.shadows === current.shadows && next.roofShadows === current.roofShadows && next.sunDirection === current.sunDirection && next.sunHeight === current.sunHeight) return current;
  return next;
}
