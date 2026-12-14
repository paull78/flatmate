import { DEFAULT_SUN_BEARING, DEFAULT_SUN_HEIGHT, LIGHT } from "@fm/editor";

// The 3D view's light (shadows.01, .03, .05, .07): a compass bearing and height shared by triangles3d, raster3d and
// the WebGL shaders. Its canonical default matches the plan's north-west light (`LIGHT`) at 55° above the horizon.

export type SunVector = Readonly<{ x: number; y: number; z: number }>;

/** Convert a compass bearing (north 0°, clockwise) and height above the horizon to a unit world direction. */
export function sunVector(bearing: number, height: number): SunVector {
  const wrappedBearing = ((bearing % 360) + 360) % 360;
  if (wrappedBearing === DEFAULT_SUN_BEARING && height === DEFAULT_SUN_HEIGHT) return DEFAULT_SUN;
  if (height === 90) return { x: 0, y: 0, z: 1 };
  const azimuth = (wrappedBearing * Math.PI) / 180;
  const elevation = (height * Math.PI) / 180;
  const horizontal = Math.cos(elevation);
  return { x: Math.sin(azimuth) * horizontal, y: Math.cos(azimuth) * horizontal, z: Math.sin(elevation) };
}

/** The unit vector toward the sun, in world metres (x east, y north, z up). */
const elevation = (DEFAULT_SUN_HEIGHT * Math.PI) / 180;
const horizontal = Math.hypot(LIGHT.x, LIGHT.y);
// Preserve the established shader/render vector bit for bit at the canonical settings.
export const DEFAULT_SUN: SunVector = {
  x: (LIGHT.x / horizontal) * Math.cos(elevation),
  y: (LIGHT.y / horizontal) * Math.cos(elevation),
  z: Math.sin(elevation),
};
// Compatibility name retained for renderer and shader callers.
export const SUN = DEFAULT_SUN;

/** A face toward the sun that lies in a shadow draws in its colour times this. */
export const SHADOW = 0.8;

/** Glass's alpha: what of the glass colour a pane adds over what lies behind it. */
export const GLASS_OPACITY = 0.35;

/** The shadow map's side, in texels, in both renderers. */
export const SHADOW_MAP_SIZE = 2048;

/**
 * The shadow pass's polygon offset (glPolygonOffset's factor and units, a unit one step of a 24-bit depth buffer): each
 * caster is pushed away from the sun by this, so a lit face never shadows itself between two texel centres.
 */
export const SHADOW_OFFSET: Readonly<{ factor: number; units: number }> = { factor: 2, units: 16 };
