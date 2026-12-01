import { describe, expect, it } from "vitest";
import { searchPalette } from "../src/view/palette-search";

// Quick add finds the lights by label and alias (lights.10, .13; lights step 04 on, AC-07). Each later row step adds its
// kinds' cases here.

const first = (query: string): string | undefined => searchPalette(query)[0]?.kind;

describe("quick add finds the lights", () => {
  it.each([
    ["ceiling light", "ceilingLight"],
    ["ceiling lamp", "ceilingLight"],
    ["downlight", "ceilingLight"],
    ["flush light", "ceilingLight"],
    ["pendant", "globePendant"],
    ["globe light", "globePendant"],
    ["dome light", "domePendant"],
    ["hanging light", "domePendant"],
    ["linear pendant", "linearPendant"],
    ["linear light", "linearPendant"],
    ["island light", "linearPendant"],
    ["bar light", "linearPendant"],
    ["track", "trackLight"],
    ["spotlights", "trackLight"],
    ["ceiling fan", "ceilingFan"],
    ["wall light", "wallLight"],
    ["wall lamp", "wallLight"],
    ["uplighter", "wallLight"],
    ["sconce", "candleSconce"],
    ["floor lamp", "floorLamp"],
    ["standard lamp", "floorLamp"],
    ["tripod", "tripodLamp"],
    ["fan", "ceilingFan"],
  ])('"%s" lists %s first', (query, kind) => {
    expect(first(query)).toBe(kind);
  });

  it('"lamp" lists the Floor lamp and the Tripod lamp by their labels before any alias match', () => {
    const rows = searchPalette("lamp");
    expect(rows.slice(0, 2).map((r) => r.kind)).toEqual(["floorLamp", "tripodLamp"]);
    expect(rows.slice(0, 2).map((r) => r.detail)).toEqual([null, null]);
  });

  it('"downlight" shows the alias in brackets', () => {
    expect(searchPalette("downlight")[0]).toMatchObject({ kind: "ceilingLight", label: "Ceiling light", detail: "(downlight)", group: "Basic" });
  });
});

describe("the Chandelier is gone (lightlook step 01, AC-01)", () => {
  it("quick add finds nothing for chandelier", () => {
    expect(searchPalette("chandelier")).toEqual([]);
  });
});
