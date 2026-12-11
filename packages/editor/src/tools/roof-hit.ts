import { boxOf, dormerViews, inBox, roofWindowViews, type Document, type EntityRef } from "@fm/domain";
import type { Point } from "@fm/protocol";

// What lies overhead on the roof at a point (roofwin.09, dormers.12): a roof window, then a dormer, each the last by ID
// where two touch. They draw at every level, so they are hit at every level.

/** The roof window whose rectangle on the plan holds the point. */
export function roofWindowAt(doc: Document, world: Point): string | null {
  const at = roofWindowViews(doc).filter((w) => world.x >= w.rect.minX && world.x <= w.rect.maxX && world.y >= w.rect.minY && world.y <= w.rect.maxY);
  return at[at.length - 1]?.id ?? null;
}

/** The dormer whose rectangle on the plan holds the point. */
export function dormerAt(doc: Document, world: Point): string | null {
  const at = dormerViews(doc).filter((v) => inBox(world, boxOf(v.rect), 0));
  return at[at.length - 1]?.id ?? null;
}

/** What is overhead at the point, a roof window before a dormer. */
export function overheadAt(doc: Document, world: Point): EntityRef[] {
  const roof = roofWindowAt(doc, world);
  const dormer = dormerAt(doc, world);
  return [...(roof ? [{ table: "roofWindows" as const, id: roof }] : []), ...(dormer ? [{ table: "dormers" as const, id: dormer }] : [])];
}
