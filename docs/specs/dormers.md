# Dormers

A dormer is a shed dormer on one slope of a shed or gable roof, a hipped end's included: a rectangle on the plan from the eave up the slope, whose front is the eave wall raised, flush with the eave, and whose own roof is one plane rising less steeply than the main slope until it meets it. Under it the ceiling is the dormer's, so everything that reads the ceiling follows it: walls, fit, the headroom lines, the area above 1.50 m, headroom per use, 3D, sections and Claude. It is an attic's way to gain standing room and a tall window under a low slope. The roof it sits in is in [roofs.md](roofs.md).

```
 side view, across the eave            on the plan (a gable falling -y/+y)
        main slope   back: where       ┌──────────────────────────────┐
           ╲          the two meet     │ ╌╌╌╌╌╌╌╌╌╌╌ Ridge ╌╌╌╌╌╌╌╌╌╌╌ │
   ┌────────╲─────╮ dormer roof        │      ┌╌╌╌╌╌╌╌╌┐  back         │
   │ front   ╲    │  (its pitch)       │ ←w→  ╎   ↓5°  ╎  cheeks       │
   │ = eave   ╲   │                    └──────┴────────┴───────────────┘
   │   wall ▢  ╲  │ room                      front on the eave wall
 ──┘ raised     ╲ │
```

## The row

The table `dormers` holds rows `{ id, falls, at, w, height, pitch }`, shared by every layout, ID `<opId>/m0`. `falls` is the slope it sits on, named as a roof window's; `at` is the centre of its front along that eave (x for a slope falling `-y` or `+y`, y for `-x` or `+x`); `w` its width along the eave; `height` the top of its front above the floor (0.00); `pitch` its roof's pitch in degrees. A file or snapshot without the table reads it as empty.

The front lies on the walls' box edge its slope falls toward, so it is flush by construction and follows that edge when a wall moves. The back is not stored: it is where the dormer's plane meets the main slope, at a depth on the plan of (height − the main ceiling at the front) ÷ (tan main pitch − tan dormer pitch). Read every dormer through `dormerViews(doc)` (`packages/domain/src/queries/dormers.ts`): its slope's part, its plane, its front, its rectangle (front, then back), its depth and its back's height; a lint rule bars the table outside the domain.

Defaults (`DORMER_WIDTH`, `DORMER_HEIGHT`, `DORMER_PITCH`): 1.60 m wide, a front at 2.20 m or 0.30 m above the eave if that is higher, 5°.

## The ceiling under it

Inside a dormer's rectangle the ceiling is the dormer's plane, never below the main slope there; elsewhere it is the main roof, whose parts, ridge, high side and edit rules a dormer leaves alone. On a rectangle's edge, its cheeks and back, a lowest-ceiling query reads the lower side and a highest-ceiling query the higher side: a piece straddling a cheek fits under the main slope, while the eave wall under the front rises to the dormer's height. Every reader of the ceiling follows: pieces' fit, decks, full walls' tops, openings' heads, stairs and guards, headroom per use and the plan's cut.

## The rule

I29, `packages/domain/src/dormers.ts`. Clauses in this order, the first broken one naming the refusal:

1. "A dormer sits in a sloped roof."
2. "A dormer is at least 0.60 m wide."
3. "A dormer's front is at least 0.30 m above the eaves" (its height minus the eave under its front).
4. "A dormer's roof is flatter than its slope" (0° up to 1° under the main pitch).
5. "A dormer stands on outside walls to the ceiling": floor walls whose outer face lies on its front's box edge and whose top is "To ceiling" cover its whole width.
6. "A dormer lies within one slope and keeps it": its rectangle, back included, inside the part of its own slope, touching a ridge or hip at most.
7. "Two dormers overlap" (touching cheeks are fine).
8. "A dormer overlaps a roof window."

I29 is checked before the pieces' fit, so an edit that breaks both (a dormer's pitch as steep as its slope over a wardrobe) names the clause, not the piece. Every roof, wall or roof-window edit that would leave a dormer breaking the rule is refused with the clause's line, the dormer never moved: back to Flat, a direction change taking its slope away, a pitch change sending its back past the ridge, an eave raised to within 0.30 m of its front, a wall under its front moved, deleted or given a fixed top, a hip added under it, a roof window placed over it. The server refuses the second of two concurrent edits that break it together as `invalid`: "A dormer would not fit".

## Its windows

A window in a dormer's front is an ordinary opening on the eave wall, placed with the Opening tool ([openings.md](openings.md)); its head may rise to 0.10 m under the front's height, and a To ceiling window runs to it. A To ceiling window across a cheek is refused: "A window to the ceiling can't cross a dormer's side".

A dormer's openings are those on a wall under its front lying wholly within its width, whatever their height (`dormerOpenings`). A move along the eave carries them by the same distance. Deleting a dormer deletes them in the same patch; the toast and Claude's reply say how many went with it: "Deleted the dormer and 1 window" (`deletedWithDormers`). A resize, a lower front or a steeper pitch that would leave one too tall, or a move that would put one off its wall or onto another opening, is refused with that opening's reason. A new dormer is placed bare.

## Commands

`addDormer { opId, falls, at, w, height?, pitch? }` and `setDormer { id, at?, w?, height?, pitch? }`, each depending on the dormer, the ceiling row, the walls under its front and the openings it carries; `deleteEntities` removes one with its openings. Each is one undo step.

## Placing

"Dormer" is a choice of the Opening tool, in its picker's Windows group after the roof windows, under a shed or gable only; under a flat ceiling the tool falls back to its default opening. Armed, the default dormer follows the pointer over the roof: its front snaps to the eave of the slope under the pointer, centred on the pointer along it (`dormer-tool.ts`). Where the add would be refused it is red with the reason; a click adds exactly the ghost and selects it. Hint: "Click over a slope to place".

## Editing

As a roof window ([roof-windows.md](roof-windows.md)): the same place in the hit list and in the click cycle under a piece, overhead at every level, and a selected dormer holds a press over the pieces under it. A drag slides it along its eave only, by the snap step; its two side grips, along the eave, change its width to the centimetre, never under 0.60 m, the other side staying (`dormer-edit.ts`); its depth follows from its height and pitch, so its back has no grip. Arrows nudge it along the eave; the cross arrows do nothing. A refused drag shows red where it would land with the reason, and leaves it where it was. Properties: a Dormer section with Width, Front height, Pitch, and Depth read only (`properties/dormer.ts`); Delete removes it with its openings.

## On the plan

In the roof's layer, at every level, on screen, on paper, in PNG, SVG and `look`, not on cards: its rectangle in the roof's long dash, and an arrow down its roof toward the front with its pitch in degrees at its centre; no arrow at 0° (`dormerSymbol` in `roof-layer.ts`). Selected or hovered in the selection's blue.

The headroom lines and the area above 1.50 m take the dormers in ([headroom.md](headroom.md)).

## In 3D

With the Roof switch on, and in `look` with the roof:

- The main slab is cut by the dormer's rectangle, run out past its front to the roof's outline, as a roof window's hole is cut (`roof-faces.ts`).
- Its own roof is a 0.15 m slab on its plane over its rectangle, with the roof's overhang past its front only, in the roof's covering (slate without one).
- Its cheeks are triangles from the main slope's underside up to its plane, faced both ways: outside in the outside walls' finish (the walls' grey without one), inside in the roof's underside colour (`dormer-faces.ts`).

A full wall is clipped under the ceiling with its dormers (`raised-clip.ts`): a standing face along its own line, stretch by stretch where the line crosses a rectangle's side, under the dormer's plane inside and the main slope outside, and joined back into one face, so the eave wall rises across the front with no seam and keeps its windows; a wall's top is lifted piece by piece, with a step across its thickness where it rises into a dormer, drawn only while the roof is hidden: with the roof on, the cheek stands in that place and closes it. A wall side's finish pattern follows the same outline. The roof's structure is cut out of each dormer's rectangle as out of a roof window's, and a dormer has no members of its own ([roof-structure.md](roof-structure.md)).

```
 the eave wall, seen from outside
            ┌──────┐  ← the dormer's front
      ┌─────┘┌──┐  └─────┐ ← the eave
      │      └──┘        │
      └──────────────────┘
```

Where two dormers of different heights touch, a wall under the shared cheek takes the higher dormer's plane, as the ceiling does, whichever was added first.

## In sections

The cut is clipped under the ceiling with the dormers, so a cut through the front rises to it. The roof's band leaves out each dormer's hole and follows the dormer's slab where the line crosses it, its overhang included, stepping at a cheek; a line along a cheek draws the dormer's band, its side being the higher. A wall past the cut takes the highest of the ceiling over its depth, a dormer's plane included, with an upright step at its sides. The height marks add a dormer's front and back where the line crosses it ([sections.md](sections.md)).

## Claude's tools

- `add_dormer { centre, width?, height?, pitch? }`: `centre` is a point on the plan over the slope, which picks the slope and its eave; the front is centred on it along the eave. Defaults as above.
- `set_dormer { dormer, centre?, width?, height?, pitch? }`; `delete` removes one, its reply's `note` naming what went with it.
- `get_drawing` lists `roof.dormers`: each `{ id, slope, from, to, height, pitch, depth }`, the slope in `falls`'s words, from and to along the eave.
- `look` draws dormers on the plan, in 3D and in sections. Refusals are the rule's lines.

## Limits

- Shed dormers only: no gable, hipped or eyebrow dormer.
- A front flush with the eave: none set back up the slope, none on a gable end wall or on the overhang.
- None across a hip or a ridge, or over two slopes; none under a flat ceiling.
- No roof window in a dormer's roof, and no dormer over a roof window.
- No overhang, members or covering of its own: it takes the roof's.
- A full wall is built to its range's top to the millimetre, so its side can sit up to half a millimetre under a dormer's plane.

## At levels

- A dormer is the drawing's, not a level's, like the roof: it draws at every level, the floor's and each loft's, and is selected and edited at every level. The rule reads the box and the walls under its front from the floor's walls only.
- Every level reads the ceiling with it: a loft under a dormer gets its headroom lines and fit from the dormer's plane, so a piece on the loft fits higher under the dormer than beside it, and a loft's cut reads the highest ceiling over its decks, never above the ridge.
- In 3D and in sections the dormer does not change with the viewed level. The levels table has its row (`packages/domain/test/levels-fixture.test.ts`).
