# Roofs

The ceiling's shape: flat, or the underside of a shed or gable roof whose eaves may come down to the floor, a gable hipped at either end or both. It covers the roof's fields and edits, what a slope does to everything under it, the roof's outline, the roof on the plan and in 3D, roof windows, beams and collar ties. The ceiling as a plain height and the collision rule are in [heights-decks.md](heights-decks.md); the 1.50 m and 2.00 m headroom lines and a room's area above 1.50 m are in [headroom.md](headroom.md).

```
 shed, falls "-y" (toward the bottom)        gable, falls "-y" or "+y": ridge along x
        high wall ─────┐                          ridge
              ╱‾‾‾‾‾‾‾‾│                        ╱‾‾‾‾‾╲
   low wall  ╱  pitch  │              eaves    ╱       ╲    eaves
   ┌────────╱          │              ┌───────╱         ╲───────┐
 box edge            box edge       box edge                  box edge
```

```
 a gable along x with a hip on the left, eave 0 at 45°, on the plan
 ┌───────────────────────────────┐ the walls' box
 │  ╲            ↑               │
 │     ╲· · · · · · ·  1.50 · · ·│ the 1.50 m line
 │     ·  ╲                      │ hip
 │  ←  ·     ╌╌╌╌╌╌╌╌╌╌ Ridge ╌╌╌│ gable end
 │     ·  ╱                      │ hip
 │     ╱· · · · · · · · · · · · ·│
 │  ╱            ↓               │
 └───────────────────────────────┘
```

## The ceiling row

A drawing has at most one row in `doc.ceilings`, under `CEILING_ID` (`"ceiling"`): the `Ceiling` type in `packages/domain/src/model.ts`. The row also holds the house's outside walls default ([finishes.md](finishes.md)).

| Field | Meaning | Read as, when absent |
|---|---|---|
| `height` | the flat ceiling, or a slope's eave (a shed's low side), in metres | 2.50 (`DEFAULT_CEILING`) with no row |
| `shape` | `flat`, `shed` or `gable` (`ROOF_SHAPES`) | `flat` |
| `pitch` | degrees | 10 (`DEFAULT_PITCH`) |
| `falls` | `-y`, `+y`, `-x` or `+x` (`FALLS`): the side the roof falls toward | `-y` |
| `ends` | `gables`, `hipStart`, `hipEnd` or `hips` (`ENDS`): a vertical gable or a hip at each end of a gable's ridge, the start being its end at the lower coordinate; kept through every shape switch, read only under a gable | `gables` |
| `overhang` | metres past the box on every side | 0.30 (`DEFAULT_OVERHANG`) |
| `covering` | the roof's `Finish` | none |

Read the roof through `roofOf(doc)` in `packages/domain/src/roof.ts`, which fills every default, and the covering through `roofCovering(doc)`. A flat ceiling has no roof.

## Where the roof is

Nothing about the roof's position is stored. `roofBox(doc)` (memoised) is the outer box of the outlines of the walls standing on the floor, in whole millimetres. Columns and walls on a deck do not count. The roof covers that box, and its eave is the underside's height at the box's edge, the walls' outer face.

- A shed is one plane rising from `height` at the box's edge on the `falls` side to the opposite edge.
- A gable is two such planes, one from each of the two opposite edges, and the ceiling is the lower of the two. Only the axis of `falls` counts: `-y` and `+y` give the same gable.
- A hipped end is one more plane, rising at the roof's pitch from that end of the box, so the ridge stops one run short of it and the hips run at 45° on the plan. On a box too short along its ridge for that, the hips meet first: a pyramid or a short ridge across, never refused for that.
- `planesOf(roof, box)` builds the planes (`Plane { c, gx, gy }`), the hipped ends' last; `roofPlanes(doc)` memoises them, and a lint rule keeps `roofPlanes(` out of the editor, which reads the parts.
- **The parts.** `partsOf(roof, box)` gives each plane's part, `{ plane, falls, ring }`, the convex piece of the outline where that plane is the lowest, and the creases, `{ a, b, kind }`, a `ridge` between opposite slopes, else a `hip`. `roofParts(doc)` memoises it. The 3D slab and walls, the plan, sections and roof windows read them.
- **The outline.** `roofOutline(doc)` is the box plus the overhang, cut where each plane passes below 0.00. Along an eave or a hipped end it reaches the overhang or eave ÷ tan(pitch) past the box, whichever is shorter, so it stops where the slope meets the floor's level. A gable end and a shed's high and sloping sides keep the whole overhang. It is a rectangle: a hip runs to one of its corners, a ridge to a gable end's side.
- **The top.** The high side (`highSide(doc)`: a shed's high wall, a gable's ridge) is the highest ceiling over the walls' box, at its corners and where creases cross it or end inside it, so a hipped box short along its ridge reads lower than its gable. The Ridge and High wall fields, Claude's `highSide`, the floor's plan cut and the 3D and section framing read it.
- With no floor walls there is no box, and a shed or gable reads its eave everywhere.

The eave and the pitch are stored, so an edit that changes the box moves the ridge with the span. Moving a wall outward never lowers the ceiling under the old box. A wall edit that leaves a piece too tall for the moved slope is refused.

## Reading the ceiling

All ceiling heights come from the planes through `ceilingAtPoint(doc, p)` (`roof.ts`), in whole millimetres. Inside a dormer's rectangle the ceiling is the dormer's plane, and every query below reads it, on a rectangle's edge the lowest queries reading the lower side and the highest the higher ([dormers.md](dormers.md#the-ceiling-under-it)). Under a flat ceiling the readers in `vertical.ts` answer the one height without the box.

| Query | Answers | Read by |
|---|---|---|
| `ceilingOver(doc, ring)` (`packages/domain/src/queries/vertical.ts`) | the lowest ceiling over a footprint: its lowest corner, or where its edges cross a dormer's | a piece's fit, a deck's top, the room over a piece (`roomOver`), hanging (`overheadOver`), guard and handrail tops, stair headroom |
| `ceilingAlong(doc, wallId)` | the lowest ceiling over a wall's outline | a fixed wall top, a new opening's default heights with no span |
| `wallRange(doc, wallId)` | a full wall's top: the highest ceiling over its outline, a crease crossing included, and at least 2 mm above its base | every range check, the cut |
| `wallTopOver(doc, wallId, from, to)` | a full wall's top over a stretch of its body: the lowest ceiling there | an opening's head and its default |
| `highestCeilingAlong(doc, a, b)`, `highestCeilingOver(doc, ring)` | the highest ceiling along a segment or over a footprint: an end or corner, a crease crossing and, over a footprint, a crease's end inside it | a new wall's top, the cut |

What follows from the table:

- **Pieces.** A piece's top must not pass the lowest ceiling over its footprint; the refusal gives the ceiling there. A piece set to "ceiling" hangs from the lowest ceiling over its footprint or from a loft's underside ([levels.md](levels.md)); on the floor, one whose bottom would pass below 0.00 is refused ([heights-decks.md](heights-decks.md)).
- **Full walls.** A wall whose top is "ceiling" follows the slope and is never refused for it, however low: under a low eave it can be a few centimetres tall, counting as at least 2 mm in the crossing and fit tests. Its range tops at its highest point, and a gable's end walls rise to the ridge. Where the lowest ceiling along it is under 0.10 m above its base, its "To ceiling" switch is disabled ([heights-decks.md](heights-decks.md)).
- **Fixed tops.** A half wall or a column with a numeric top is at least 0.10 m tall (`MIN_WALL_TOP`) and must stay under the lowest ceiling over its outline (invariant `I17`, `ceilingViolations` in `packages/domain/src/ceiling.ts`).
- **Openings.** A head keeps 0.10 m (`HEAD_CLEAR`) under the wall's top over its own span, where a missing sill or head is also worked out; a To ceiling window's top runs 0.10 m under it at each point ([openings.md](openings.md)).
- **Decks.** A deck's top must not pass the lowest ceiling over its rectangle.
- **Stairs and guards.** Headroom reads the ceiling over each tread ([stairs.md](stairs.md)). A guard's or a handrail's top stops at the lowest ceiling over its edge ([guards.md](guards.md)).
- **The cut.** Under a slope the plan's cut reads the highest ceiling: see [levels.md](levels.md).

## Setting the ceiling

`setCeiling { height?, shape?, pitch?, highSide?, falls?, overhang?, ends? }` (`packages/domain/src/commands/heights.ts`) writes the one row. What is not given stays.

- **One edit rule** (`nextCeiling`, `solveRoof`):
  - A height alone, on a slope over walls, keeps the high side (the ridge, a shed's high wall) and solves the pitch, refused past 1° to 60° ("The pitch would be 60.3°; it must be between 1° and 60°") or at the ridge ("The eaves would reach the ridge at 3.70 m", on a shed "The low wall would reach the high wall at …").
  - A height with a pitch sets both. A high side keeps the eave and solves the pitch over the roof being set, its new shape, direction and ends included, so a height with a high side solves between them.
  - A pitch keeps the eave. A height with a shape, direction, ends or overhang, or with no walls, keeps the pitch.
  - Refused: `pitch` with `highSide` ("Give the pitch or the high side, not both"), a high side when the shape is or becomes flat ("A flat ceiling has no high side") or with no walls ("Draw the walls first: the ridge is measured over them").
- **The ridge's 1.00 m** (`MIN_RIDGE`). A roof edit over walls is refused when, measured on the same walls' box, it leaves the ridge or high wall under 1.00 m and lower than it was: "The roof's ridge would be 0.80 m; it must be at least 1.00 m", or on a shed "The roof's high wall would be 0.80 m; it must be at least 1.00 m". Edits that keep or raise it pass; an Ends change is checked like any other. With no walls nothing is measured, and wall edits never meet it, so walls drawn after the roof can leave a ridge under 1.00 m.
- **A first slope.** When the row holds no `falls`, a first Shed or Gable falls across the box's shorter span: `-x` when the box is deeper in y than it is wide in x, else `-y`. It takes the default pitch and overhang. The direction is stored and never follows a wall.
- **Shapes.** Flat to a slope keeps the height as the eave. A slope back to Flat keeps the eave as the height, and is refused when anything stands above it; with the eave under 1.00 m and no height given it is refused: "A flat ceiling is at least 1.00 m: raise the eaves first". With a height given, that height is the flat ceiling. The pitch, direction, ends, overhang and covering stay on the row while it is flat.
- **Ends.** A flip of "Ridge along" changes `falls` only, so a hip stays at the ridge's start or end: "Hip on the left" becomes "Hip on the bottom", "Hip on the right" "Hip on the top", and back.
- **Rounding.** `height` and `overhang` are kept to the millimetre; a solved pitch is unrounded. A non-finite number is refused as "Invalid height".
- **Checks.** The result is validated whole, so every fit, wall, opening and level rule applies. The command depends on the ceiling row, every wall and every placement. Raising the ceiling against a loft is in [levels.md](levels.md).

Limits (`I17`):

| Value | Range | Constants |
|---|---|---|
| `height`, flat | 1.00 to 10 m | `MIN_CEILING`, `MAX_CEILING` |
| `height`, a slope's eave | 0 to 10 m | `MAX_CEILING` |
| `pitch` | 1° to 60° | `MIN_PITCH`, `MAX_PITCH` |
| `overhang` | 0 to 1.00 m | `MAX_OVERHANG` |
| high side | at most 10 m | `MAX_HIGH_SIDE` |

The last four are checked only under a shed or a gable. An eave out of range reads "The eaves must be between 0.00 and 10 m" (on a shed "The low wall …"). The ridge's 1.00 m is a refusal of roof edits, not a limit of I17.

Presets (`ROOF_PRESETS`), rules of thumb:

| ID | Label | Shape | Eave | Pitch |
|---|---|---|---|---|
| `tinyShed` | Tiny house shed | shed | 2.75 m | 10° |
| `tinyGable` | Tiny house gable | gable | 2.30 m | 35° |
| `smallShed` | Small home shed | shed | 2.50 m | 10° |
| `smallGable` | Small home gable | gable | 2.50 m | 25° |
| `aFrame` | A-frame | gable | 0.00 m | 60° |

Every preset has gables at both ends. `roofPresetOf(roof)` matches to the centimetre and the tenth of a degree, and a gable with a hip matches none. An attic has no preset: its Eaves, Ridge, Pitch and Ends are set one by one, the preset reading Custom.

## Properties' Ceiling section

With nothing selected, Properties shows the Ceiling section (`ceilingFields` in `packages/editor/src/properties/ceiling.ts`). Field IDs are `ceiling.<name>`; each commit is one `setCeiling`.

| Field | Shown for | Notes |
|---|---|---|
| Preset | every shape | the five, or a disabled "Custom"; one sets shape, eave, pitch and Gables |
| Shape | every shape | Flat, Shed, Gable |
| Height | flat | |
| Low side | shed | Bottom, Top, Left, Right (`FALLS_LABELS`): `-y`, `+y`, `-x`, `+x` |
| Ridge along | gable | Length or Width: Length is the box's longer axis. A change sets `falls` to `-y` (ridge along x) or `-x` |
| Ends | gable | Gables, Hip on the left, Hip on the right, Hips; Hip on the bottom and Hip on the top for a ridge along y (`endsSides`) |
| Low wall (shed), Eaves (gable) | slopes | the eave, `height`; typed over walls it keeps the high side and the pitch follows |
| Pitch | slopes | degrees to one decimal, with percent and rise per 12 read-only beside it |
| High wall (shed), Ridge (gable) | slopes | the high side; typing it solves the pitch |
| Overhang | slopes | |

Under a slope a Roof section follows with one Covering row (field IDs `roof.<name>`).

## The roof on the plan

`roofLines(doc, style)` in `packages/editor/src/view/roof-layer.ts` draws the roof overhead, at every level and on paper, from `roofParts`. A flat ceiling draws nothing.

- The edge: the roof's outline (`roofEdge`), in a long dash (`style.roof`), longer than the dash of pieces above the cut and of decks' edges.
- Every crease, ridge or hip, in the same dash. "Ridge" sits beside each ridge, a quarter of its length in from its end farther from the box's middle: above a ridge along x, right of one along y. Where the hips meet at a point there is no ridge and no word.
- An arrow down each part with the pitch in degrees beside it. On a long slope it stands a quarter of the box from its middle along the eave toward the lower coordinate, on a gable also a quarter of the box's depth toward that slope's eave. Under hips a long slope's arrow keeps that place only while it lies wholly in its part, else it goes to the part's centroid, as a hipped end's does. Where a roof window's or a dormer's rectangle covers that place, the arrow and its pitch move along the fall line to the nearest place clear of every such rectangle, toward the eave first, stem and pitch still in the part (`clearPlace` in `roof-layer.ts`); with no clear place they stay.
- Each roof window: [roof-windows.md](roof-windows.md#on-the-plan).
- Each dormer: [dormers.md](dormers.md#on-the-plan).
- Project cards leave the lines out. PNG, SVG, a sheet's fit and Claude's `look` frame the roof's outline.

## The roof in 3D

- **Walls.** A full wall is built to its highest point, cut under the parts' planes, and its top faces are lifted onto the slope (`underCeiling` in `packages/editor/src/view3d/ceiling-clip.ts`). Joint caps compare tops at the joint (`wallTopAt`, not rounded).
- **The Roof switch.** `View3dState.roof`, per viewer, off by default, toggled by the UiAction `toggleRoof3d`. On, no wall is hidden and the roof draws over the house. Under a flat ceiling the same switch is named Outside and draws no roof ([finishes.md](finishes.md)). See [view3d.md](view3d.md).
- **The slab.** `roofFaces(doc, style, finishes)` in `packages/editor/src/view3d/roof-faces.ts`: one slab per part of the roof's outline (with hips, a trapezoid per long slope and a triangle per hipped end, or what the slopes give where the hips meet first), its underside on the part's plane and its top 0.15 m above (`ROOF_THICKNESS`). Parts meet at the creases with no side face there, and each crease is drawn once along the top as a line in the slab's shaded colour, so a ridge or a hip reads between tops of one flat colour. A stove's pipe or a fireplace's stack rises through it to 0.90 m above its top over the piece's centre, with a cap ([fireplaces.md](fireplaces.md)). Without a covering it is slate grey (`style.roof`).
- **The covering.** `setRoofCovering { finish }` sets or clears it (`null`). It is refused under a flat ceiling ("A flat ceiling has no roof") and for a motif that is not a roof's. Motifs: [finishes.md](finishes.md). With the viewer's Finishes switch on (always, in Claude's `look`), the slab's top and edges take the covering's colour; the underside stays slate. The pattern is laid along the eave and up the slope in true length. A pattern finer than 0.05 m (`MIN_SPACING_3D`) is left out. The plan never shows the covering.
- **Roof windows.** The slab is cut round them: [roof-windows.md](roof-windows.md#in-3d).
- **Dormers.** The slab is cut by each dormer, which draws its own slab and cheeks, and walls rise under it: [dormers.md](dormers.md#in-3d).
- **Sections.** A section clips its cut under the ceiling, draws the roof's band over the roof's outline, bent where the line crosses a ridge or a hip and broken over a roof window, following a dormer's roof where it crosses one, and gives walls past the cut their sloped tops ([sections.md](sections.md)).

## Roof windows

Plain and balcony roof windows in a slope, their sizes, rule, commands, editing and drawing: [roof-windows.md](roof-windows.md). Shed dormers on a slope, raising the ceiling under them: [dormers.md](dormers.md).

## Beams and collar ties

The roof's own rafters, purlins and ridge beam are options of the roof: [roof-structure.md](roof-structure.md).


A beam is a piece, kind `beam` (`packages/domain/src/kinds-more.ts`): a level timber hung from what is over it, its ends into walls. Its width is its length.

| Preset (`BEAM_PRESETS`) | Length × depth | Height | Elevation |
|---|---|---|---|
| Beam (the kind's default) | 2.40 × 0.15 m | 0.20 m | ceiling |
| Heavy beam | 2.40 × 0.20 m | 0.30 m | ceiling |
| Collar tie | 1.80 × 0.10 m | 0.15 m | ceiling |

- **The kind row.** `beam: true` (`isBeam`), no use zones, no front line. It stands in every layout state, kept in step like a stair (`inEveryLayout`), and switches kind only with another beam (`kindsSwitchable`). Quick add also finds it by joist, collar tie, tie beam, rafter tie and girder.
- **Into walls.** A beam meets no wall or column: `fitViolations` and `footprintFit` (`packages/domain/src/queries/fit.ts`) skip that pairing. On the floor its centre must lie in a room, outside every floor wall's body (`wellRoom`); with its centre under a wall it is "not inside a room".
- **Decks and pieces.** A beam meets pieces and decks by height range, and by range alone: it passes over a platform it does not stand on. It may not pass through a loft's slab.
- **Where it hangs.** From `overheadOver` ([levels.md](levels.md)). Under a 2.50 m flat ceiling a default beam spans 2.30 to 2.50 m; under a hollow loft with its top at 2.15 m it spans 1.83 to 2.03 m.
- **Lights under it.** A ceiling light, pendant, track light or fan whose footprint overlaps a beam's hangs from its underside ([lights.md](lights.md)); any other hung piece meets the beam. A beam edit moves the lights under it, and is refused if one would drop into another piece or a fan below its headroom.
- **Following the roof.** A beam stays level. Under a slope it hangs from the lowest ceiling over its footprint, so a tie across a gable meets the slopes at its ends, and a shorter tie hangs higher.
- **Dragging** (`beamPlace` in `packages/editor/src/snapping/contact.ts`). Placing or dragging never turns a beam. A long side within the snap tolerance of a wall face it faces square on slides flush with it. Under any hollow deck, a platform included, with the centre under the slab, a long side within the tolerance of a slab edge (a hole's side included) slides flush with it from below, and no guide then moves it off. Ctrl snaps nothing.
- **Drawn.** On the plan as any piece: crossing the cut, its outline and two lines along its length at a third and two thirds of its depth; wholly above the cut, a dashed outline. In 3D one box in the wood shade.

## Claude's tools

The full list is in [mcp.md](mcp.md).

- `set_ceiling` takes `preset` (a preset's ID, `aFrame` among them), `shape`, `height` (the flat height, or the eave from 0; alone over walls it keeps the high side), `pitch` or `highSide` (never both), `falls` (`lower`, `upper`, `left`, `right`: Properties' Bottom, Top, Left, Right, so `lower` or `upper` gives a gable's ridge along x), `ends` and `overhang`. A preset gives the shape, the eave, the pitch and gables at both ends; the other values given override it, and a `highSide` replaces the preset's pitch.
- `ends` is `none`, `both` or the hipped end's side in the words of `falls` (`left` or `right` for a ridge along x, `lower` or `upper` along y), read on the roof the edit leaves: refused on a shed or flat ("Only a gable has hipped ends") or for a side off its ridge ("This ridge's ends are left and right", or "lower and upper").
- `get_drawing` lists `ceiling` (the flat height or the eave) and, under a slope, `roof`: `shape`, `falls`, `ends` for a gable (in the same words), `lowSide`, `pitch`, `highSide`, `overhang` (metres to the millimetre, pitch to 0.1°), `covering` when it has one, `structure` when on ([roof-structure.md](roof-structure.md)), and `windows` when it has any ([roof-windows.md](roof-windows.md#claudes-tools)). A room partly under a ceiling lower than 1.50 m lists `areaAbove150`.
- `add_roof_window` and `set_roof_window`: [roof-windows.md](roof-windows.md#claudes-tools).
- `set_finish` with `roof: true` sets the covering.
- `look` takes `roof` for the 3D view only: the Roof switch for that picture. Its plan pictures show the headroom lines.
- A beam is placed with `place_object` (kind `beam`, a preset), sized with `set_size` and listed by `get_drawing` with its "ceiling" elevation.

## Limits

- On a row that has never taken a shape, Flat stores no slope, given or not: pitch, falls and overhang sent to such a row are accepted and not stored, so the first Shed or Gable takes the shorter span; ends sent to it are stored, read once it is a gable. A click on the pressed Flat button, or `set_ceiling` with `shape: "flat"` and the height it has, changes nothing and adds no undo step.
- Once the row has had a shape, a flat row keeps any finite pitch or overhang sent to it; the next slope is then refused by the bounds.
- One roof over the whole box. An L-shaped house's roof covers its empty corner. No valleys, half-hips, hipped ends with a pitch of their own or roofs per level.
- Roof windows' limits: [roof-windows.md](roof-windows.md#limits); dormers' (shed dormers only, flush with the eave): [dormers.md](dormers.md#limits).
- One storey per drawing: two floors drawn side by side stand under one roof.
- The overhang is equal on every side but stops where a slope meets the floor's level, along eaves and hipped ends; it takes part in no check.
- The plan gives the pitch in degrees only, and the ridge and hips are long dashes. Roofs get no sheet of their own.
- No ceiling finish.
- A beam is always level: no rafters, purlins or ridge beam following the slope. Nothing checks that a beam rests on anything, its structural size, or a door's head under it. Beams are pieces, never wall or column rows.

## At levels

- **The roof is the drawing's, not a level's.** The box comes from the floor's walls alone; a wall or column on a loft never moves it. Its heights are above the floor (0.00), whatever a thing stands on. Hips and eaves change the ceiling every level reads, and a ridge under 2.40 m lowers the floor's cut ([levels.md](levels.md)).
- **On a platform or a raised floor.** A piece's absolute top (its surface's top plus its elevation and height) is checked against the lowest ceiling over its footprint.
- **On a loft.** The same check applies to a loft's pieces. The deck's own top must stay at or under the lowest ceiling over its rectangle. A full wall on a loft runs from the deck's top to the highest ceiling over its outline and is never refused for being low; a fixed top on a loft stays under the lowest. A loft's cut reads the highest ceiling over its decks ([levels.md](levels.md)).
- **Hung pieces.** A hung piece passing below the floor is refused on the floor, and below a platform's or a loft's top as overlapping the deck ([heights-decks.md](heights-decks.md)).
- **The plan.** The roof's edge, creases and arrows draw at every level, the floor's and each loft's.
- **Headroom.** The lines are measured from the shown level's surface ([headroom.md](headroom.md)).
- **Beams.** A beam on the floor passes over a platform and hangs from the ceiling, never from a platform's underside. Under a hollow loft it hangs from the loft's underside. A beam standing on a deck hangs from what is over it, its own deck left out, and lies on that deck as any piece does ([heights-decks.md](heights-decks.md)); the room test for its centre applies on the floor only. A hung light hangs from a beam whose underside is above its surface's top.
- **Roof windows.** [roof-windows.md](roof-windows.md#at-levels).
- **3D.** The slab, its roof windows and the sloped walls do not change with the viewed level.
