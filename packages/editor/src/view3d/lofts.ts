import { levels, type Document } from "@fm/domain";
import type { Item3d } from "./types";

/**
 * The 3D items less the lofts (camera3d.50): every level above the floor goes, with each of its decks (slab and holes),
 * its guards, the walls standing on it and the pieces standing on it. The floor's own items stay, stairs and ladders up
 * to a loft included, and so do platforms, which lie below the floor's cut and so aren't levels.
 */
export function withoutLofts(doc: Document, items: readonly Item3d[]): readonly Item3d[] {
  const lofts = new Set(levels(doc).slice(1).flatMap((l) => l.deckIds));
  if (lofts.size === 0) return items;
  return items.filter((i) => {
    switch (i.item) {
      case "deck": return !lofts.has(i.deck);
      case "guard": return !lofts.has(i.key.slice(0, i.key.lastIndexOf("/"))); // `${run.deck}/${i}`
      case "wall": return !lofts.has(doc.walls[i.wall]?.base ?? "");
      case "piece": return !lofts.has(doc.placements[i.placement]?.deck ?? "");
      case "floor": return true;
    }
  });
}
