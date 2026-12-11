// The sample houses people see in the project list (samples.01): each a seed on the kit, in the order they're listed.
import type { Step } from "../seed-kit";
import { studio20ftSteps } from "./studio-20ft";
import { gooseneck30ftSteps } from "./gooseneck-30ft";
import { notchedCottageSteps } from "./notched-cottage";
import { twoLofts28ftSteps } from "./two-lofts-28ft";
import { atticHomeSteps } from "./attic-home";
import { tokyoLoftSteps } from "./tokyo-loft";
import { treeHouseSteps } from "./tree-house";

/** `slug`: the seed file's name, also the site's page slug and the demo's `?sample=` (spec demo). */
export type Sample = { readonly name: string; readonly slug: string; readonly prefix: string; readonly steps: () => readonly Step[] };

export const SAMPLES: readonly Sample[] = [
  { name: "20 ft studio", slug: "studio-20ft", prefix: "studio20", steps: studio20ftSteps },
  { name: "28 ft two lofts", slug: "two-lofts-28ft", prefix: "lofts28", steps: twoLofts28ftSteps },
  { name: "30 ft gooseneck", slug: "gooseneck-30ft", prefix: "goose30", steps: gooseneck30ftSteps },
  { name: "Notched cottage", slug: "notched-cottage", prefix: "cottage", steps: notchedCottageSteps },
  { name: "Tokyo loft", slug: "tokyo-loft", prefix: "tokyo", steps: tokyoLoftSteps },
  { name: "Attic home", slug: "attic-home", prefix: "attichome", steps: atticHomeSteps },
  { name: "Tree house", slug: "tree-house", prefix: "treehouse", steps: treeHouseSteps },
];
