import { describe, expect, it } from "vitest";
import { sceneFaces, STYLE_3D, type Face3d, type PieceItem } from "../../src/index";

// Glass is every face in the windows' glass colour (shadows.05, AC-06): sceneFaces marks it, and nothing else.

const piece = (objectKind: string, extra: Partial<PieceItem> = {}): PieceItem => ({
  item: "piece", placement: `p/${objectKind}`, object: `o/${objectKind}`, objectKind, config: "default",
  ring: [{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }, { x: 1, y: 2 }], centre: { x: 1.5, y: 1.5 }, rotation: 0, w: 1, d: 1, bottom: 0, top: 1, selected: false, ...extra,
});

describe("glass faces", () => {
  it("marks every face in the glass colour, from the items, the roof and the structure alike, and no other", () => {
    const pane: Face3d = { points: [{ x: 0, y: 0, z: 1 }, { x: 1, y: 0, z: 1 }, { x: 1, y: 0, z: 2 }], holes: [], color: STYLE_3D.glass, owner: "roof" };
    const tile: Face3d = { ...pane, color: STYLE_3D.roof.top };
    const faces = sceneFaces({ items: [piece("block")], hidden: new Set(), roof: [pane, tile] });
    expect(faces.filter((f) => f.glass === true)).toEqual([{ ...pane, glass: true }]);
    expect(faces.every((f) => (f.color === STYLE_3D.glass) === (f.glass === true))).toBe(true);
  });
});
