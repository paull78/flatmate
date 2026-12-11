# Headroom

Under a sloped roof, where a person can stand, and where a piece can't be used for lack of headroom. Wherever the ceiling crosses 1.50 m or 2.00 m (`HEADROOM_HEIGHTS`) over a level's floor, the plan draws that line, and a room partly under a ceiling lower than 1.50 m gets a second area, its floor above 1.50 m. The 1.50 m figure is the common one, shown beside the area, never instead of it. The roof itself is in [roofs.md](roofs.md).

```
 a gable along x, eave 0 at 45°, on the plan (box 8 × 6 m)
 ┌──────────────────────────────┐
 │· · · · · · 1.50 · · · · · · ·│  y 4.50
 │╌ ╌ ╌ ╌ ╌ ╌ 2.00 ╌ ╌ ╌ ╌ ╌ ╌ ╌│  y 4.00
 │╌╌╌╌╌╌╌╌╌╌╌ Ridge ╌╌╌╌╌╌╌╌╌╌╌╌│  y 3.00
 │╌ ╌ ╌ ╌ ╌ ╌ 2.00 ╌ ╌ ╌ ╌ ╌ ╌ ╌│  y 2.00
 │· · · · · · 1.50 · · · · · · ·│  y 1.50
 └──────────────────────────────┘
   area above 1.50 m: the floor between the 1.50 lines
```

## The lines

The queries are in `packages/domain/src/queries/headroom.ts`.

- **The region.** `headroomRegion(doc, z)`: where the ceiling is at least z, the walls' box cut by each plane's half-plane. The ceiling is the lowest of the roof's planes, so the main region is one convex ring. With dormers the region is that ring plus each dormer's piece, its rectangle where its plane is at least z (`headroomPieces`): a main line stops at a dormer's cheek, a line runs across a dormer where its plane passes z, and a cheek carries a line where the dormer is above z and the main slope below. Only the roof counts: a loft's underside or a beam makes no line.
- **The segments.** `headroomLinesAt(doc, level)` gives the region's edges lying on the roof at the level's surface plus 1.50 m and plus 2.00 m, cut to the level's floor: at the floor's level the rooms' floors less their holes, the rings their areas use, a platform ignored; at a loft's level its slab, the deck's fills less its holes. A line turns the corner at a hip. Only the heights with segments are listed, so a house whose ceiling is 2.00 m or more over every room has none at the floor's level.
- **Drawn.** `headroomLayer` (`packages/editor/src/view/headroom-layer.ts`) draws them in the `headroom` layer, after the openings and before the roof's lines, each height in its own dash (`PlanStyle.headroom`: `ink`, `line`, `textSize`, and a `dash` per height). Segments meeting end to end make one unbroken piece, labelled once, "1.50" or "2.00", beside the middle of its longest segment: above a line along x or right of one along y, or on the other side for every label of that slope when one would land off the floor. A room's tag keeps off the floor's labels, as off a deck's label ([walls-rooms.md](walls-rooms.md)).
- **Where they show.** On screen at every level, in PNG and SVG exports, on sheets and in Claude's `look`. Project cards leave them out. There is no switch.

## The area above 1.50 m

`areaAbove(doc, zoneId, h)` is a room's floor where the ceiling is at least h, its holes left out as in its area, the dormers' pieces added with their overlap counted once. It is null when the ceiling is at least h over the whole floor, read at the floor's corners on the same planes as the lines; that null is the one rule for whether the figure shows.

- **Properties.** The Room section shows "Above 1.50 m" ("22.80 m²") read only, after Area.
- **The rooms table.** The room's detail line ends " · 22.80 m² above 1.50 m", on sheets and in Properties' Rooms section ([export.md](export.md)).
- **Claude.** get_drawing's room summary lists `areaAbove150` in m² ([mcp.md](mcp.md)).
- Properties and the table hide a figure that rounds to the room's own area; get_drawing keeps it. The room's tag, free floor, named areas and decks have none.

## Headroom per use

Where a piece can't be used for lack of headroom, the roof blocks its use zone, a warning like a piece in it and never a refusal ([furniture-use.md](furniture-use.md#use-zones)). The rule is in `packages/domain/src/queries/zone-headroom.ts`, read by `clearanceWarnings`.

- **Postures.** A use zone is **Sit** for a kind you sit at (`sitAt`, or a table or desk with its chairs, `aggregate`) and for a Bed, a Mattress and a Lift bed, whose edge you sit on before standing up; **Stand** for every other kind: getting up from a sofa is standing. A Stand zone needs the ceiling 2.00 m over its surface, a Sit zone 1.50 m (`STAND_HEADROOM`, `SIT_HEADROOM`, the two heights above), so at the floor a zone is blocked exactly when it crosses its line.
- **The rule.** `underRoof`: the zone's part inside the walls' box not wholly inside `headroomRegion(doc, surface + h)`, a corner less than 1 mm past the line counting as on it. Past an outer wall a zone is blocked by that wall, not by the roof. An `L` front is checked strip by strip and listed once; a side turned off has nothing to check.
- **Sit-up room.** A Bed, a Mattress and a Lift bed down have a sit-up area (`sitUpArea`): the strip across the whole width, 0.60 m deep from the head (`SIT_UP_DEPTH`; the back edge, where the placement's centre point lies). It needs the ceiling at the mattress's top plus 0.90 m (`SIT_UP_ABOVE`). The mattress's top is the piece's top, but no more than 0.55 m over its bottom, where the 3D bed draws it, since a Bed's stored height is its headboard's: a Bed needs 1.45 m, a Mattress 0.25 m tall 1.15 m. Only the roof blocks it.
- **Door swings.** A door's swing (a swing, double or folding door's, [openings.md](openings.md#swing-zones)) needs the ceiling at the door's head over the surface its wall stands on: a door in a wall across a slope, swinging toward the eave, has its swing blocked by the roof. A sliding or pocket door has no swing, so it is never blocked.
- **Shown.** A blocked zone is drawn and listed as any blocked zone: "Wardrobe's front is blocked by the roof", "Bed's sit-up room is blocked by the roof", "Door's swing is blocked by the roof"; a sit-up area is drawn only when blocked, and its row selects the bed. get_drawing lists `by: "roof"` and names the area "Bed (o3) sit-up room" ([mcp.md](mcp.md)).

```
 section across a slope                plan, the 2.00 line
         ╲ roof                        ┌───────────────────────┐
          ╲          2.00 ─ ─ ─ ─      │ ┌──────┐              │
   ┌──┐    ╲                           │ │wardr.│              │
   │  │ ▒▒▒▒╲  zone under 2.00:        │ └──────┘              │
   │  │      ╲ blocked by the roof     │  ▒▒▒▒▒▒ front zone    │
   └──┘       ╲                        │╌╌╌╌╌╌╌╌╌ 2.00 ╌╌╌╌╌╌╌╌│
                                       └───────────────────────┘ eave
```

## Limits

- Two fixed heights, 1.50 m and 2.00 m: no height of one's own, no per-tread headroom on stairs, no floor-area rule per country.
- No minimum door height; a balcony roof window's zone is not checked against the roof.
- Headroom per use counts the roof only: a loft's underside, a beam or a piece over a bed blocks no sit-up room. A Murphy bed, a sofa bed and a loft bed have none, and no zone on a loft is checked.

## At levels

- **At the floor's level** the lines are measured from 0.00 and cut to the floor's rooms; a platform's top is ignored, as for the room's area.
- **At a loft's level** they are measured from the loft's top and cut to its slab, so a loft under a slope can show them where the floor shows none. A loft has no area figure of its own; a sheet drawing a loft's level lists the floor rooms' figures in its rooms table.
- **Only the roof counts.** A loft's slab over the floor's lines changes nothing, and neither does a beam.
- **Headroom per use: floor and platforms.** A zone is measured from its surface: the floor, or a platform's top, so a Stand zone on a 0.45 m platform needs 2.45 m. Nothing on a loft's level is checked, a door's swing on a loft's wall included (no wall stands on a platform): a loft is a place to crouch or crawl, so the standing and sitting heights don't fit it. Sit-up room is floor only too, measured: under the sample tiny houses' roofs a mattress on a loft at 2.15 m has 0.52 m (the 28 ft gable) and 0.77 m (the 20 ft studio's shed) over its top at its head, short of the 0.90 m the rule asks, and no honest change to such a house finds the rest (a roof 0.15 to 0.40 m higher on a road-going house, or a loft too low to stand under). Checked, it would warn on nearly every tiny-house loft, so it would tell nothing; a bed or mattress on a loft has no sit-up area (`sitUpArea` is null off the floor's level). The levels table has a row for it.
- The levels table (`packages/domain/test/levels-fixture.test.ts`) has a row asserting the segments at the floor and at a loft on a sloped fixture, one for headroom per use at the floor, on a platform and on a loft, and one for a door's swing at the floor and on a loft.
