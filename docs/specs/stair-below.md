# Stair from below

A placeholder for the stair that comes up through the floor from the storey below, as an attic is reached: the opening in the floor, its guards, and the flight drawn down to a break line. Only the opening and its guards are real; the steps below the floor are drawn, not modelled.

## The kind

`stairFromBelow`, "Stair from below", is a furniture kind of its own, not a stair ([stairs.md](stairs.md)): no risers, going, size checks, headroom or links. Its row in `OBJECT_KINDS` (`packages/domain/src/kinds-more.ts`) has `fromBelow: 0.26`, the tread going its symbols draw, read by `fromBelowOf`; every other kind has `fromBelow: null`. One configuration, `standard`, 0.90 × 2.60 m and 1.00 m tall, and one preset, Standard. It switches with no other kind (`kindsSwitchable` compares `fromBelow`), and it takes no colour.

A placement's `at` is the middle of its back edge, as for every piece ([furniture.md](furniture.md)); that edge is the arrival end, where you step off the flight, so turning it turns the way it goes down. Its height range runs from the floor to its guards' top (the object's `h`), so a bed over it is refused and a pendant above it is not. It is placed by a click like a piece and linked in every layout like any new piece; it takes nothing from its room's area, and nothing warns about an open side.

## Its guard

The object stores `belowGuard: { kind, left, right, end }` (`LayoutObject` in `packages/domain/src/model.ts`), required on a `fromBelow` kind and refused on any other ("Only a Stair from below has this guard"). The kind is `railing` or `glass`, the same on every side; `none` is refused, with "switch a side off instead". The sides are named as you walk up, toward the back edge: `left`, `right`, and `end`, the side away from the back edge. The back edge is never guarded. A new one has all three on, Railing (`NEW_BELOW_GUARD`), and the guard's height is the object's `h`.

`setStairBelow { objectId, guard?: { kind?, height? }, sides? }` (`packages/domain/src/commands/stair-below.ts`) patches it: one kind for every side, a height from 0.30 to 1.10 m written to `h` in every configuration (`GUARD_HEIGHT_TEXT` otherwise), and any of the three sides on or off. `placeObject` takes `belowGuard` whole; a duplicate copies it. After any edit its `h` stays within 0.30–1.10 m and its elevation 0 (`stairBelowViolations` in `packages/domain/src/stair-below-checks.ts`), so a size, a height or an elevation from Properties or Claude can't move it off; and a new one takes no typed height while placing (`lowerable` is false).

Its runs come from the one guard query, `guardRuns` (`packages/domain/src/queries/guards.ts`, see [guards.md](guards.md)), after the decks': for each side that is on, from 0 to its height, cut where a wall closes the side (`againstSpans`). A run carries `object` (the stair's ID) and `state` (its placement's layout), so the plan, the 3D view and sections draw a stair from below's guards only in the layout it stands in.

## On the plan and on paper

Its symbol (`stairBelowLines` in `packages/editor/src/view/symbols/below.ts`) draws treads every `fromBelow` from the back edge down to a break line at 58% of the length from the back, and an arrow down the flight; past the break nothing is drawn. Resized longer, it draws more treads at the same spacing. A box under 0.50 m long or 0.20 m wide draws one diagonal. The break line is the stairs' (`breakLine` in `packages/editor/src/view/break-line.ts`), kept inside the box. "DN" is a label beside the box where a stair writes "UP" (`stairBelowLabel`). Its guards draw through the guards layer like a deck's. The PDF and SVG draw the same; a project card colours it from its 3D parts like any piece ([cards.md](cards.md)).

## In 3D and in sections

A flat near-black panel 2 mm above its floor over the whole box (the `well` slot, `#1d1c1b`), and a 1 mm band of the `dark` slot, 4 cm deep, at each of the first 20 treads from the back edge; nothing below the floor and no 1.00 m box. Its guards are guard items like a deck's ([view3d.md](view3d.md)). A section cuts its guards and the 2 mm panel.

## Properties

Width and Depth, then a Guards group: Left, Right and End switches, Kind (Railing, Glass) and Height (`packages/editor/src/properties/stair-below.ts`, field ids `below.<name>`). Each row is one `setStairBelow`, one undo step. The piece has no Kind row and no Height section: the Guards' Kind and Height are its own. Its card is the last in the palette's Stairs group.

## Claude

`place_object` with kind `stairFromBelow` takes `guard { kind?, height? }` and `sides { left?, right?, end? }`; either builds the object's guard from the new one's, so another kind refuses it. `set_stair_below { object, guard?, sides? }` changes them. `get_drawing` lists `guard { kind, height }` and `sides { left, right, end }` on a stair from below only ([mcp.md](mcp.md)).

## Limits

- No hole in the floor and no storey below: the well has no depth, and the floor under it is still the room's.
- Straight only: no L or spiral from below.
- One guard kind for every side; no handrail down the flight.

## At levels

Floor only: a stair from below arrives through the floor, and a deck or loft has no floor below it in this drawing. On a platform or a loft it is refused with the wheel well's reason, "Stair from below stands on the floor only, not on Loft, in Layout", even where it would also pass the ceiling there (`isFloorOnly` in `packages/domain/src/stair-below.ts`). On a loft's level it is hidden with its guards, as any floor piece under the level ([levels.md](levels.md)).
