# Roof windows

A roof window is a rectangle in one slope of a shed or gable, a hipped end's included, drawn only: it changes no fit, headroom or ceiling height. It is Plain, or Balcony: two sashes that open into a small balcony, so a person on the room's floor stands with head and shoulders outside. The roof it sits in is in [roofs.md](roofs.md).

## The row

The table `roofWindows` holds rows `{ id, at, w, l, falls, type }`, shared by every layout, ID `<opId>/r0`: `at` its centre on the plan, `w` its width across the slope, `l` its length along it in true length, `falls` the slope it keeps, set by every add, move or resize from the part under its centre (a row without it reads that part), and `type` "balcony" for a balcony window. A plain window has no `type` key, never `type: "plain"`, so drawings saved before the balcony window load and save unchanged. On a hipped end its length runs down that end's fall; on the plan it covers w × l·cos(pitch). Read every window through `roofWindowViews(doc)` (`packages/domain/src/queries/roof-windows.ts`): its slope, plane, `stretch` (1 / cos pitch), its rectangle on the plan, its four corners and its type (`roofWindowType`); a lint rule bars the table outside the domain.

```
 a gable falling -y/+y, seen on the plan
 ┌──────────────────────────────┐
 │   ┌╌╌╌╌┐                     │  upper slope
 │   ╎┌──┐╎ roof window         │
 │   ╎└──┘╎                     │
 │╌╌╌└╌╌╌╌┘╌╌╌╌ Ridge ╌╌╌╌╌╌╌╌╌╌│
 │                              │  lower slope
 └──────────────────────────────┘
```

The type changes only how the window is drawn and whether it has a clear zone: its sizes, fit and refusals are a plain window's, and switching the type keeps the size.

## Sizes

Width 0.30 to 2.00 m, length 0.30 to 2.60 m (`ROOF_WINDOW_SIZES`), to the millimetre, one range for both types. Presets (`roofWindowPresets(type)`), their ids unique across both types so an id alone names one size:

| Type | Presets (width × length, m) | Default |
|---|---|---|
| Plain (`ROOF_WINDOW_PRESETS`) | Small 0.55 × 0.78, Medium 0.78 × 0.98, Large 0.78 × 1.18, Wide 1.14 × 1.18 | Large |
| Balcony (`BALCONY_ROOF_WINDOW_PRESETS`) | Medium 0.78 × 2.52 (`balconyMedium`), Large 0.94 × 2.52 (`balconyLarge`), Wide 1.14 × 2.52 (`balconyWide`) | Large |

The balcony sizes are a common make's balcony windows.

## The rule

I28, `packages/domain/src/roof-windows.ts`. Clauses in this order, the first broken one naming the refusal, none naming a window: "A roof window sits in a sloped roof"; "A roof window is 0.30 to 2.00 m across and 0.30 to 2.60 m along its slope"; "A roof window lies inside the walls' box" (never on the overhang); "A roof window lies within one slope and keeps it" (within the part whose `falls` is its own, touching a ridge or hip at most); "Two roof windows overlap". A window over a dormer is refused by the dormer's rule: "A dormer overlaps a roof window" ([dormers.md](dormers.md#the-rule)). A side less than 1 mm past an edge, a ridge, a hip or another window is on it. Over walls, lofts, stairs and pieces is fine. Every roof or wall edit that would leave a window breaking it is refused with the clause's line, the window never turned or moved: back to Flat, a shape or direction change that takes its slope away, a lower pitch, a wall moved inward, a hip added or removed under it, and a wall edit that brings a ridge or hip under it. The server refuses the second of two concurrent edits that break it together as `invalid`: "A roof window would not fit".

A balcony window has no clause of its own: it sits wherever a plain window of its size fits, at any pitch and at any height on its slope, and is drawn open whatever the pitch.

## The clear zone

A balcony window's clear zone is a rectangle on the floor as wide as the window, 0.90 m deep (`BALCONY_ZONE_DEPTH`), from under its low edge running uphill, into the room (`balconyZone` in `packages/domain/src/queries/balcony-window.ts`). Where the window's plan is less than 0.90 m deep the zone runs past its high edge. It is shared by every layout and warned on in each like a door's swing (`clearanceWarnings`): a piece, a column or a wall that overlaps it in plan and reaches into its band, from the floor to 1.20 m, blocks it, a warning, never a refusal. A window whose low edge lies over a wall's body has its zone blocked by that wall. A plain window has no zone. In the editor a blocked zone is ringed and marked like any warning, counted, and listed as "Balcony roof window's floor is blocked by …", the row selecting the window.

```
 plan                       ┌──────────┐ window on the plan (w × l·cos pitch)
                            │▓▓▓▓▓▓▓▓▓▓│ zone: width w, 0.90 m deep
                            │▓▓▓▓▓▓▓▓▓▓│
                            └──────────┘
                                 ▲ low edge (eave side)
```

## Commands

`addRoofWindow { opId, at, w, l, windowType? }` and `setRoofWindow { id, at?, w?, l?, windowType? }`, each depending on the window and the ceiling row only; `deleteEntities` removes one. `windowType` is "plain" or "balcony" (a command's own `type` field is taken), absent meaning Plain on an add and the window's own type on a set; any other value is refused as "Invalid type". Every move or resize keeps the type.

## Placing

"Roof window" and "Balcony roof window" are choices of the Opening tool, in its picker's Windows group under a shed or gable only ([openings.md](openings.md)). Armed, the type's default window follows the pointer over the roof (Large 0.78 × 1.18, or the balcony Large 0.94 × 2.52), and a click places exactly the ghost: its rectangle and its type (`roof-window-tool.ts`, `armed-opening.ts`). A refused place is red, and a click toasts the rule's line. Hint: "Click over the roof to place". Placing or dragging a balcony window (not with Ctrl, not by a side grip), a low side on or within 1 mm of the body of a floor wall that crosses its fall under its width moves to that wall's room-side face, rounded away from the wall, so snapped to the eave it lands on the eave wall's inner face and its clear zone starts in the room (`offWalls` in `roof-window-edit.ts`).

## Editing

As a deck hole: step 8 of the hit list ([tools.md](tools.md)), and under a piece in the click cycle after the pieces and before a hole, so a second click on the piece selects it; a press acting as floor unless it is selected alone; a drag by the snap step whose sides land on the walls' box's edges and other windows' sides, never on a ridge or hip (`roof-window-edit.ts`); arrow nudges; four side grips, never under 0.30 m, the length set in true length to the centimetre; Properties' Roof window section with Type (Plain | Balcony: one setRoofWindow that keeps the size), Preset among the type's presets (Custom when none matches), Width, Length and the centre read only (`properties/roof-window.ts`); Delete. `R` toasts "A roof window follows its slope"; Cmd+D does nothing.

## On the plan

Each roof window: its rectangle on the plan in the roof's long dash, and a thin solid rectangle `ROOF_WINDOW_FRAME` (0.06 m) inside it, the frame's inner edge (`roofWindowSymbol` in `packages/editor/src/view/roof-layer.ts`); selected or hovered in the selection's blue. A balcony window adds one thin solid line across its width, between the frame's inner sides, where its two sashes meet: `BALCONY_LOWER_SHARE` (0.45) of its plan length up from its low edge (`balconySashLine`, the `meet` of `balconyLines` in `packages/domain/src/queries/balcony-window.ts`, which 3D reads too). On screen, on paper, in look and in the Opening tool's ghost alike.

## In 3D

A slope with roof windows is cut round them with the decks' `slabFills`, over the part's box and, for a part that is not its own box (a triangle, a trapezoid), each piece clipped to the part (`view3d/roof-cut.ts`). One top and one underside face per piece of slab, the windows as holes, so no outline crosses the top; the covering's pattern leaves the holes and is laid from the part's corner, so it runs on across them. A window touching a ridge, a hip, another window or, where the outline stops at the walls' box, the eave notches the slab's ring instead of making a hole that touches it. Each window draws a frame (`STYLE_3D.roofWindowFrame`) from its rectangle to one 0.06 m inside, underside to top, whose outer faces close a notch, and a see-through pane in the windows' glass 0.03 m below the top ([view3d.md](view3d.md)) (`roof-window-faces.ts`). A balcony window is drawn open, one pose at any pitch with no pane in the slab (`balcony-faces.ts`): the lower sash (`BALCONY_LOWER_SHARE`, 0.45 of the length) hinged on the low edge and standing upright, the top sash (the other 0.55) hinged on the high edge and lying level over the opening, and a railing in each side's triangle between the upright sash and the slope, its third corner where the sashes meet when closed. Each is a thin panel 0.06 m thick with a frame 0.06 m wide and a pane in the windows' glass, so it shows from both sides; the lines come from `balconyLines`, as the plan's do. Look draws the same faces. With the Roof switch off, and on cards, nothing is drawn.

## In sections

A section's roof band breaks over a roof window ([sections.md](sections.md)). A balcony window draws as a plain one of its size, through it and beyond it: sections draw roof windows by hand, not from the 3D faces.

## Claude's tools

- `get_drawing` lists the roof's `windows` when it has any: each `{ id, centre, width, length, slope }`, the slope in `falls`'s words, and `type: "balcony"` on a balcony window (the listing's key; the tools' argument is `kind`). A blocked balcony zone is listed in its layout's `blocked` as "Balcony roof window <id> zone", by each blocker; with a region, when the window's centre lies in it.
- `add_roof_window` takes `centre`, a `kind` (`plain` or `balcony`) and a `preset` or a `width` and a `length` (Large of its type by default; sizes given win over a preset's); `set_roof_window` takes `roofWindow` and any of `centre`, `kind`, `preset`, `width`, `length`, a new kind keeping the size; `delete` removes one. A preset alone names its type, so `balconyLarge` makes a balcony window; a preset of another type than the one given is refused: "balconyLarge is a balcony window's preset; a plain window's are small, medium, large, wide". Other refusals are the rule's lines.

## Limits

- No other kind (fixed, centre-pivot, top-hung), none in a dormer's roof, no glass seen through, no escape or daylight checks, none on a flat ceiling or the overhang, none turned off their slope's axes.
- A balcony window is always drawn open, and sections draw it closed, as a plain window: there is no open or closed state.
- A balcony window's side grips and Ctrl leave its low side where they put it: over a wall's body, its zone is blocked by that wall.

## At levels

- Roof windows draw at every level, the floor's and each loft's, and are selected and edited at every level; the Opening tool places one at any level. The rule reads the box from the floor's walls only. A window changes no range on a platform, a raised floor or a loft.
- In 3D the slab and its roof windows do not change with the viewed level.
- A balcony window's clear zone is floor only: it lies on the floor, its band from the floor up, whatever is under the window, because the zone of a roof feature has no surface of its own to follow. On a platform under the zone, a piece standing on the platform reaches into the band and blocks it; the platform itself, a deck, blocks no zone. Under a loft, the loft's slab and the pieces on it lie above the band and block nothing, while a piece on the floor under the loft does. Its warning shows at the floor level only. The levels table has its row (`packages/domain/test/levels-fixture.test.ts`).
