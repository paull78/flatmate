import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

// The spec speaks of Claude's tools by their names now (toolsreview AC-10), and each roadmap entry that will add or
// change a Claude tool says which, in a closing "Claude: …" line (toolsreview AC-09, toolsreview.09).

const DIR = new URL("../../docs/specs/", import.meta.url);
const docs = readdirSync(DIR)
  .filter((f) => f.endsWith(".md"))
  .map((name) => ({ name, lines: readFileSync(new URL(name, DIR), "utf8").split("\n") }));

/** Each removed tool or argument, as a test on one line of a document. */
const GONE: [string, (line: string) => boolean][] = [
  ["set_desk, set_chairs or set_opens_into", (l) => /\bset_(desk|chairs|opens_into)\b/.test(l)],
  ["toCeiling as an argument of add_window or set_opening", (l) => /`(add_window|set_opening)`/.test(l) && l.includes("`toCeiling`")],
  ["copy_layout's from", (l) => l.includes("`copy_layout`") && /copy_layout[^.]*`from`/.test(l)],
  ["add_stair's deck", (l) => /add_stair \{[^}]*\bdeck\b/.test(l)],
  ["a roof window tool's type or window", (l) => /`(add|set)_roof_window` takes[^.;]*`(type|window)`/.test(l)],
];

/** The roadmap entries that will add or change a Claude tool, by their bold titles. */
const TOUCHING = [
  "Pieces outside the walls.",
  "Dropped ceilings.",
  "Furniture from your own outline.",
  "Homes on several floors.",
  "An eye-level 3D view.",
  "A clipping plane in 3D.",
  "Blinds on windows.",
  "Window dressings, the rest.",
  "Lights, the rest.",
  "Stacking helpers.",
  "Walk paths.",
  "Sizes, the rest.",
  "More pieces.",
  "Decks of any shape.",
  "Walls under a deck, rooms on a loft.",
  "Columns and hangers.",
  "More stairs.",
  "Stair from below, the rest.",
  "Trailer, the rest.",
  "The roof terrace.",
  "Gable dormers.",
  "A dormer set back from the eave.",
  "Roof shapes, the rest.",
  "Openings, the rest.",
  "Finishes, the rest.",
  "Interior wall crossings.",
  "Named areas, the rest.",
  "Faster drawing.",
  "Schedules.",
  "The 3D view on the PDF.",
];

describe("the spec and Claude's tools (toolsreview AC-09, AC-10)", () => {
  it("no spec document names a removed tool or argument", () => {
    const found = docs.flatMap((d) => d.lines.flatMap((l, i) => GONE.filter(([, bad]) => bad(l)).map(([what]) => `${d.name}:${i + 1} ${what}`)));
    expect(found).toEqual([]);
  });

  it("the scan catches each removed name", () => {
    const old = [
      "| `set_chairs` | `object`, `round` |",
      "- `add_window`: `wall`, `offset`, `height`, `toCeiling`, `sheer`.",
      "- `copy_layout` copies `from` under `name`.",
      "- `add_stair { layout, kind, deck, at }` runs `placeStair`.",
      "- `set_roof_window` takes `window` and any of `centre`.",
    ];
    for (const l of old) expect(GONE.some(([, bad]) => bad(l)), l).toBe(true);
  });

  it("the roadmap entries that touch Claude carry a Claude note, and the review entry is gone", () => {
    const roadmap = docs.find((d) => d.name === "roadmap.md")?.lines ?? [];
    const missing = TOUCHING.filter((title) => {
      const entry = roadmap.find((l) => l.startsWith(`**${title}**`));
      return entry === undefined || !/ Claude: [^.]+\.$/.test(entry);
    });
    expect(missing).toEqual([]);
    expect(roadmap.some((l) => l.startsWith("**Claude's tools, reviewed.**"))).toBe(false);
  });
});
