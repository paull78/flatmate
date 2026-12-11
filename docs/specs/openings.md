# Openings

Doors, windows, open passages and curtains: the data, the kinds, how an opening fits its wall along it and in height, swing zones, the Opening tool and Properties. How each kind draws on the plan and in 3D, and a window's dressings, are in [openings-drawn.md](openings-drawn.md). Openings sit on walls and are shared by every layout. They take part in no room, area or free-floor computation, and the plan draws them over the wall layer.

## Data

```ts
Opening = { id, wall, kind, offset, width, side: "left" | "right", hinge: "a" | "b",
            glazed: boolean, sill, head: number | "ceiling", sheer?: "glass" | "floor", shutterBox?: true }
```

- `Opening` is in `packages/domain/src/model.ts`. `offset` is metres from the wall's joint `a` to the opening's start, so moving the wall's joints carries the opening.
- `side` is the side of the a → b direction the opening opens to or hangs on. `hinge` is the span's end nearer joint `a` or `b`.
- `sill` and `head` are metres above the wall's bottom (the floor, or the top of the deck the wall stands on). A head of "ceiling" is a To ceiling window (below), whose top is worked out from the wall's, never stored. `openingOutline` in `packages/domain/src/queries/opening-outline.ts` gives every opening's outline on its wall, and `openingRange` there the range above the floor, its top the outline's highest point. Every view reads them.
- A kind that ignores `side`, `hinge` or `glazed` keeps the stored value, so switching back restores it. `sheer` and `shutterBox` are absent when off, never stored empty.

Commands (`packages/domain/src/commands/openings.ts`), each result validated as a whole document:

- `addOpening`: a row `${opId}/d0`, with `wall`, `kind`, `offset` and optional `width`, `side`, `hinge`, `glazed`, `sill`, `head`, `sheer`, `shutterBox`. Defaults: the kind's width, side left, hinge `a`, not glazed, and a missing sill or head from `openingDefaults` at the wall's base, under the wall's lowest top over the opening's span (Heights and sills). Refused on a column's row.
- `moveOpening`: sets `offset`.
- `setOpening`: sets any of kind, offset, width, side, hinge, glazed, sill, head (a number or "ceiling"), sheer, shutterBox; an offset and a width together move one end and keep the other. `sheer: "none"` and `shutterBox: false` remove them.
- `removeOpening`: deletes the row.

Deleting a wall, or a joint with its walls, deletes their openings in the same patch (`deleteEntities`). A wall split inside an opening's reach is refused ("A wall can't end inside door d0"), and so is a column placed over one ("A column can't cover door d0"); openings past the cut move to the new fragment at the same place in the world (`carryOpenings`). An opening moved onto a wall running the other way flips its `side` and `hinge`, so it stays the same door (`rehost` in `packages/domain/src/commands/split-openings.ts`). Splits and joins are in [wall-editing.md](wall-editing.md); the wall chain that measures the gaps between openings, where a typed piece sends `setOpening` (width) or `moveOpening`, is in [walls-rooms.md](walls-rooms.md).

## Kinds

Every per-kind fact is a column of `OPENING_KINDS` in `packages/domain/src/opening-kinds.ts`. Only the plan's symbols and the 3D faces switch on the kind, for geometry; every other reader reads a column. `OPENING_KIND_IDS` gives the picker's order; the tool starts with `swing`.

| Kind | Label | Side label | Hinge label | Glass | Clearance | Width, default (m) |
|---|---|---|---|---|---|---|
| `swing` | Swing door | Side | Hinge | glazed | square | 0.50 to 2.00, 0.80 |
| `double` | Double door | Side | none | glazed | twoSquares | 0.80 to 2.40, 1.20 |
| `sliding` | Sliding door | Side | Parks at | glazed | none | 0.50 to 2.00, 0.80 |
| `pocket` | Pocket door | none | Pocket at | never | none | 0.50 to 1.20, 0.80 |
| `folding` | Folding door | Side | Stacks at | never | strip | 0.50 to 3.00, 0.90 |
| `slidingGlass` | Sliding glass door | none | none | always | none | 1.00 to 4.00, 2.40 |
| `window` | Fixed window | none | none | always | none | 0.30 to 4.00, 1.00 |
| `casement` | Casement window | Side | Hinge | always | none | 0.30 to 1.20, 0.60 |
| `twoLeaf` | Two-leaf window | Side | none | always | none | 0.60 to 2.40, 1.20 |
| `passage` | Open passage | none | none | never | none | 0.50 to 3.00, 0.90 |
| `curtain` | Curtain | Hangs on | none | never | none | 0.50 to 3.00, 0.80 |

The other columns:

- `group`: the first six rows are Doors, the three windows Windows, the passage and the curtain Doorways.
- `noun`, used in messages (`openingLabel`): "Door" for the Doors, "Window" for the Windows, "Opening" for the Doorways.
- `fromFloor`: true for every kind but the three windows. Such a kind has sill 0.
- `tool`: `add_window` for the three windows, `add_door` for the rest.
- `framed`: true for every kind but `passage` and `curtain`.
- `hingeAt`: `far` for `sliding` and `pocket`, whose leaf needs wall past the hinge end; `near` for the rest.
- `pocket`: true for `pocket` only. `dressings`: true for the three windows only. `toCeiling`: true for `window` only.
- `walkThrough`: true for the Doors and the passage. Door steps read it: [surroundings.md](surroundings.md).
- `glass` "glazed" means by the stored `glazed` flag. `hasGlass(o)` answers for 3D panes and sections.

## Fit on a wall

Invariant `I12` (`openingViolations` in `packages/domain/src/validate-openings.ts`) is checked after every edit. Nothing is clamped: an edit that breaks it is refused, and so is lowering a wall or the ceiling under a head.

- Every opening is on an existing wall. A column's row holds none.
- Its reach lies within the wall: from 0 to the centre-line length. `wallReach` (`packages/domain/src/queries/openings.ts`) is the span, plus one width past the `hinge` end for a kind with `pocket`.
- Two openings on one wall whose reaches overlap along it must be apart in height (see Heights). Touching along the wall is allowed.

Messages name the opening: "Door d0 doesn't fit on wall w3", "Door d1 overlaps window d0 on wall w3", "Pocket door p needs 0.80 m of wall past its end". A width outside the kind's range is refused by label: "Sliding glass door width must be between 1.00 and 4.00 m". How refusals show is in [warnings.md](warnings.md).

`suggestOpening(doc, wall, point, kind)` gives what a click proposes: the kind's default width centred on the point's projection, shifted to stay within the wall; `side` from the side of the wall the point is on; `hinge` at the wall end nearer the point, or the other end for a `far` kind.

## Heights and sills

```
 a wall's elevation, its bottom at 0 (the floor, or its deck's top)
 ------------------------------------- top
        +---+  head <= top - 0.10        +-----+
        | W |                            |  W  |
        +---+  sill                      +-----+   0.10 m of wall between
        +---+  head                      +-----+   two stacked openings
        | D |                            |  W  |
 -------+---+---- bottom: a door's sill 0 +-----+
```

- `defaultOpeningHeights(fromFloor, wallHeight)`: 0 to 2.10 for a `fromFloor` kind, 0.90 to 2.10 for a window, the head dropped to 0.10 m (`HEAD_CLEAR`) under a lower wall's top and never under the sill. `openingDefaults` (`packages/domain/src/queries/openings.ts`) gives it the wall's height over the opening's span, under a slope a full wall's lowest top over that stretch (`wallTopOver`); `addOpening` and the Opening tool take a new opening's heights from it.
- A drawing saved without heights reads each opening at these defaults on its wall (`fillOpeningHeights` in `packages/domain/src/serialize.ts`).
- Fit in height, to the millimetre (a To ceiling window has its own limits, below): a `fromFloor` kind's sill is 0; a sill is never below the wall's bottom; the opening is at least 0.30 m tall (`MIN_OPENING_HEIGHT`); the head stays 0.10 m under the wall's top, and a shutter box needs 0.25 m of wall above the head. Under a sloped ceiling the top is the lowest over the opening's own span (`wallTopOver`). The refusal carries the values: "A door's head must be at least 0.10 m under its wall's top, at 2.15 m".
- Stacking: two openings whose reaches overlap along the wall keep 0.10 m of wall between the lower one's head and the upper one's sill, or 0.25 m (`SHUTTER_BOX.height`) when the lower one has a shutter box. A pocket fills its wall only up to its door's head, so a window may sit above it.
- `openingHeightsFor(o, kind, { sill?, height? })` is the one rule Properties, `setOpening` and Claude's tools share. A given sill keeps the opening's height; a given height keeps its sill. A kind switch within `fromFloor` kinds, or within windows, keeps both. A window becoming a `fromFloor` kind takes sill 0 and keeps its head. A `fromFloor` kind becoming a window keeps its head and takes sill 0.90; the result is refused when under 0.30 m tall. On a To ceiling window a given sill keeps "ceiling" and a given height is refused ("A window that follows the ceiling has no height to type; turn To ceiling off first").

## To ceiling

A fixed window's top can follow its wall's top: its head is "ceiling", and its top runs 0.10 m (`HEAD_CLEAR`) under the wall's top, measured vertically, at every point of its span. On a gable end a window across the apex takes a pointed top and one beside it a sloped one; under a flat ceiling or along an eave the top is level. Its sill stays a number.

```
     a gable end glazed whole: To ceiling windows side by side, a door below the middle one
              /\
             /##\
            /##|#\           # glass   | frames meeting
           /###|##\
          /####|###\
         /-----+----\        0.10 m of wall
        /     |door| \
```

- **The outline.** `openingOutline` gives (distance along the wall from joint `a`, height over the wall's bottom) pairs, counter-clockwise from the sill's start: the sill's two corners, then the top's points, with a point wherever the top meets a ridge or hip. The top is the lowest of the ceiling's planes over the wall's two faces, less 0.10 m, to the millimetre. The outline is convex. An end whose top meets the sill is one corner, so a window under the apex can be a triangle. A numeric head gives a rectangle.
- **Who may.** A kind with `toCeiling` (the fixed window), on a full wall (one whose top is the ceiling), with no sheer or shutter box. Otherwise refused: "A casement window can't follow the ceiling", "A window follows the ceiling only on a full wall", "A window that follows the ceiling takes no sheer curtain or shutter box", and across a dormer's cheek "A window to the ceiling can't cross a dormer's side". Under a dormer's front its top is level; a dormer's windows are carried and deleted with it ([dormers.md](dormers.md#its-windows)).
- **Limits (I12).** At each end of its span the top may come down to the sill, never below it ("The ceiling comes down below the window's sill at one end"); its tallest point is at least 0.30 m (`MIN_OPENING_HEIGHT`) over the sill. Every edit is checked, so a roof edit (a lower eave, a smaller pitch), a wall edit that moves the roof, a number typed for its wall's top, or a deck raised under a loft wall's window, that would break one is refused.
- **Stacking.** A To ceiling window's head for stacking is its outline's highest point, so it is never the lower of two; a door under it keeps 0.10 m of wall below its sill as any opening does. Windows side by side may touch, and their frames meeting read as mullions.
- **Off.** Switching off keeps the sill and takes the lowest top over the span as the head, to the millimetre, with no 2.10 m cap (`ceilingOffHead`). A true triangle can't switch off: its rectangle would be 0 tall. A kind switch away from the fixed window takes that head first, as it drops a dressing.

## Swing zones

`swingZone(doc, openingId)` in `packages/domain/src/queries/clearance.ts` gives one rectangle per opening on its `side`, on the wall face, across its span. Its depth comes from the `clearance` column:

- `square`: the width. A swing door's square, one corner at the hinge.
- `twoSquares`: half the width: a double door's two squares side by side, as one rectangle.
- `strip`: 0.15 m (`FOLD_DEPTH`), a folding door's strip.
- `none`: no zone.

A zone is a warning, never a refusal. `clearanceWarnings(doc, stateId)` reports a zone that overlaps a piece of the layout or a wall body other than its own wall; a column blocks it, named as a column. Only a piece or wall whose height range reaches into the zone's band blocks it: from the surface the door's wall stands on to 1.20 m above it (`ZONE_CLEAR_ABOVE`). A rug blocks nothing. The warning's name is "Door's swing"; the roof too ([headroom.md](headroom.md)). The checks per layout are in [layouts.md](layouts.md).

A casement's and a two-leaf window's swing is drawn but not checked.

## The Opening tool

Key `D`, at every level (`packages/editor/src/tools/opening-tool.ts`).

- Hovering a wall the viewed level reaches previews the armed kind as `suggestOpening` places it, with the level's heights. The preview is red where the add would be refused, and the reason shows at the pointer.
- A click sends `addOpening` with the previewed values, never glazed. The kind stays armed across placements. A refused click toasts the reason.
- The floating bar shows one `KindPicker` button (`packages/web/src/panels/KindPicker.tsx`): the armed kind's icon and name, opening a list of the eleven kinds under their three group names (and the two roof windows, below). Picking a kind sends `pickOpeningKind`, which also selects the tool.
- **Roof window, dormer.** Under a shed or gable the picker also lists "Roof window", "Balcony roof window" and "Dormer" in the Windows group, after the wall windows: choices of the tool, not rows of `OPENING_KINDS`, so a wall opening's Kind field never offers them. Armed (`ArmedOpening`, the default kind under a flat ceiling), the tool hovers no wall: over the roof the choice's default follows the pointer, red with the reason where the add would be refused; a click adds exactly it and selects it. Roof windows: [roof-windows.md](roof-windows.md#placing); dormers: [dormers.md](dormers.md#placing).
- There is no flip key while placing: side and hinge come from the pointer. Escape returns to Select.

With the Select tool:

- An opening wins a click over its wall; a joint wins over both. Openings stacked on one stretch share the point: a click picks the lowest the level can select, and a click on the selected one the next one up, round again.
- A drag on its body slides the opening along its wall: the drag along the wall is rounded to the snap step (exact with Ctrl) and the offset kept to the centimetre. The drop sends `moveOpening`.
- **End grips.** A selected opening shows a square grip at each end of its span, on its wall's centre line (`openingEnd` in `view/handles.ts`), hit before its body, its wall and the joints; on an opening shorter on screen than 32 px they sit 8 px past its ends, so its middle stays the body. Over a grip the cursor is the resize cursor along the wall; over the body, the move cursor. Dragging a grip moves that end along the wall and keeps the other (`tools/opening-end.ts`): the width changes by the snap step (to the centimetre with Ctrl), and within the snap tolerance (10 px) the end lands on the wall's clear end, at the corner wall's face, or on a neighbouring opening's end, a catch winning over the step; the width stops at the kind's range. While dragging, the opening redraws at its new width, the wall's chain shows the gaps around it, and the width shows by the grip; a refused width (past a neighbour, past the wall's end, a pocket off the wall, a To ceiling window past its limits) draws red with its reason. The drop sends one `setOpening` with the offset and the width, one undo step; Esc cancels. The Opening tool still places at the kind's default width, and leaves the new opening unselected.
- Arrow keys do not move an opening. Delete removes it.

## Properties

`openingFields` in `packages/editor/src/properties/opening.ts` builds the panel from the kind's row; each change is one `setOpening` and one undo step.

- Opening: Kind (the same `KindPicker`).
- Size: Width; Sill (windows only); Height (head minus sill); To ceiling, a switch on a kind with `toCeiling`. On, Height reads "To ceiling" and can't be typed; the sill stays editable. The switch is off with the reason under it on a half wall and while the window has a sheer or shutter box; while it is on, the Sheer curtain and Shutter box are read-only with the reason under them.
- Swing: the side under its row's label (Left or Right); the hinge under its row's label (Start or End); Glazed, where the row's glass is "glazed".
- Dressing, on kinds with `dressings`: Sheer curtain (None, Sill, Floor) and a Shutter box switch.

A field the row leaves out is hidden and its value stays stored. Switching kind with no width clamps the width into the new range about the same centre; the result is refused only if it does not fit its wall or meets another opening.

## Claude's tools

The tool list and replies are in [mcp.md](mcp.md). The opening tools (`packages/mcp/src/opening-tools.ts`):

- `add_door`: `wall`, `offset`, and optional `kind` (the `add_door` rows, `swing` by default), `width`, `side`, `hinge`, `glazed`, `height`.
- `add_window`: `wall`, `offset`, and optional `kind` (`window` by default, `casement`, `twoLeaf`), `width`, `side`, `hinge`, `sill`, `height` (a number, or "ceiling" for a To ceiling window), `sheer` ("none", "glass", "floor"), `shutterBox`.
- `set_opening`: `opening`, and any of `offset`, `kind`, `width`, `side`, `hinge`, `glazed`, `sill`, `height`, `sheer`, `shutterBox`. `height: "ceiling"` sets the head "ceiling", as the listing gives it; a number on a To ceiling window switches it off as Properties does, then takes that height from its sill. The opening keeps its ID. With an offset and another change it tries move then change, then change then move, and sends the first order the rules accept.
- Each tool's width bound spans its kinds' ranges (`add_door` 0.50 to 4.00, `add_window` 0.30 to 4.00, `set_opening` 0.30 to 4.00); the domain refuses a width outside the kind's own. `height` is the opening's own height, from its sill.
- An add with neither `sill` nor `height` sends none, and `addOpening` fills them under the wall's lowest top over the opening's span, as the Opening tool does. Under a gable with eave 2.00 m at 45°, a 0.20 m wall along the eave has its top at 2.00 over any span (the ceiling at its outer face; 2.20 at its inner one), so a door takes 0.00 to 1.90 and a window 0.90 to 1.90. An add with only one takes the other from a new opening of the kind on a tall wall (a window's sill 0.90, height 1.20), so a low wall may refuse it.
- `get_drawing` lists openings under their wall in offset order, each with its `id`, `kind`, `name` (the label), `offset`, `width`, `height`, a window's `sill`, only the `side`, `hinge` and `glazed` its row uses, and `sheer` and `shutterBox` only when set. A To ceiling window lists `height: "ceiling"` and `top: { lowest, highest }`, metres over the wall's bottom as its sill is.

## Limits

- No sheer or shutter box on a door or doorway. A sheer is not checked against pieces.
- No open or closed state for a door, stored or per viewer.
- No sill on a door, no arched or round windows. Only the fixed window follows the ceiling, and only on a full wall. A section cut along a wall, inside its thickness, draws a To ceiling window up to its lowest top. Roof windows and dormers sit in the roof ([roofs.md](roofs.md#roof-windows)).
- No door or window on a wall too low over its span: an opening is at least 0.30 m tall with 0.10 m of wall above its head (I12), so a wall whose top over the span is under 0.40 m above its bottom holds none. A low wall under an eave below 0.40 m is such a wall, its top being at most the eave, the ceiling at its outer face.
- A pocket's wall thickness is not checked.

## At levels

The rule is in [levels.md](levels.md). No wall stands on a platform or a raised floor, so no opening does either; an opening is on a floor wall or on a wall standing on a loft.

- **Shown.** `openingShown(doc, openingId, level)` in `packages/domain/src/queries/levels.ts` answers "cut", "above" or "hidden". An opening on a loft's wall belongs to that loft's level and is hidden at every other, the floor included. An opening on a floor wall shows at each level by its own range: whole where the cut crosses it, dashed above the cut, not drawn below it.
- **Picked.** An opening is selectable where the level draws it. At the floor every opening on a floor wall is selectable, even one under the cut; one on a loft's wall is not selectable there.
- **Placed.** The Opening tool reaches a wall standing on the viewed surface and, from a loft, a floor wall the loft's cut crosses (`wallOpenableAt`). A wall on a loft holds every kind; on a wall standing on the viewed surface the heights are the defaults, measured from that surface. On a floor wall seen from a loft, `openingDefaults` gives a window a sill 0.30 m above the loft's top and a head 0.10 m under the wall's top, and refuses a `fromFloor` kind: "A door on this wall starts at the floor: place it from the floor's level".
- **Swing.** A door on a loft's wall has the same zone, cut at the deck's rectangle (`clippedToDeck`); a hole in the deck, such as a stairwell, does not cut it, and a swing wholly past the edge is no zone. Its band starts at the deck's top, so a piece on the loft blocks it and a piece under the loft does not. Its warning shows at the loft's level, where the door is cut, and `get_drawing` lists it with the others.
- **Measured.** The wall chain measures a loft wall's openings at the loft's level.
- **To ceiling.** A To ceiling window on a loft's wall works as on the floor: its sill from the deck's top, its top 0.10 m under the same ceiling. Raising the deck under it is refused where it would break its limits. It is cut at a level whose cut crosses its range, its highest point included.
- **Drawn and dressed:** [openings-drawn.md](openings-drawn.md#at-levels).
