# The roof's structure

Exposed timber under a shed or gable roof: rafters down each slope, purlins along them, a ridge beam and hip rafters, set as options of the roof and laid out from its planes. Drawn, and read by one placing rule: a hung piece that drops to fit stops under them ([furniture.md](furniture.md#placing-a-piece)); fit doesn't refuse a piece that meets one, and nothing is placed or moved by hand. A level beam or collar tie is still a piece ([roofs.md](roofs.md)).

```
   section across the ridge               from inside, the roof off
          ▲ ridge beam                    ┃   ┃   ┃   ┃   ┃   ← rafters at ≤ spacing,
         ╱█╲                            ━━╋━━━╋━━━╋━━━╋━━━╋━━  ← purlins at even heights
     ▮  ╱   ╲  ▮  ← purlins, cut          ┃   ┃   ┃   ┃   ┃
       ╱     ╲                            ┃   ▢   ┃   ┃   ┃   ← cut round a roof window
```

## The row

The ceiling row's optional `structure`, absent when off, flat as the wire requires of a row's fields: `{ purlins, spacing, colour, rafterWidth, rafterDepth, purlinWidth, purlinDepth, ridgeWidth, ridgeDepth }` (`packages/domain/src/roof-structure.ts`). Each width is across the member, each depth hangs below the ceiling's plane.

| Value | Default | Range |
|---|---|---|
| `purlins` (per slope) | 1 | 0 to 3, whole |
| `spacing` (the most between rafters) | 0.60 m | 0.30 to 1.20 m |
| `colour` | `wood` | `wood` or `dark` |
| rafter width × depth | 0.06 × 0.18 m | widths 0.03 to 0.40 m, depths 0.05 to 0.60 m |
| purlin width × depth | 0.12 × 0.24 m | the same |
| ridge beam width × depth (hip rafters too) | 0.12 × 0.24 m | the same |

`setRoofStructure { structure | null }` sets or clears it, as `setRoofCovering` sets the covering: only the ceiling row changes, only values out of range are refused ("Rafter spacing must be between 0.30 and 1.20 m"), and none of the roof's height or fit checks run. Under a flat ceiling it is refused ("A flat ceiling has no roof"); a structure set before the ceiling turns flat is kept, as the covering is, and draws nothing. `setCeiling` keeps it. A row saved before it reads as off.

## The layout

`roofMembers(doc)` (`packages/domain/src/queries/roof-members.ts`) lays the members out from `roofParts`, the roof windows and the dormers; each member is its top edge, on the plane it hangs from, with its kind's width and depth.

- **Rafters** run square to each slope's eave, from the walls' box (their outer faces) up to the ridge, a hip or the high wall. Along the eave they lie between the gable walls' inner faces, the first and last flush with them, evenly spread with no gap over the spacing.
- **Purlins** run along each slope between the gable walls' inner faces, at even heights between the eave and the top: one at half, three at quarters.
- **The ridge beam** runs along each ridge between the gable walls' inner faces. **Hip rafters**, at the ridge beam's size, run along each hip from the walls' box. Rafters and purlins stop at a hip.
- **Roof windows** cut the rafters and purlins crossing them, at the window's rectangle widened by half the member's width.
- **Dormers** cut them the same way at each dormer's rectangle; a dormer has no members of its own ([dormers.md](dormers.md#in-3d)).
- **A low eave.** A member stops where its underside would meet the floor (0.00), as a rafter bears on its plate.

## Where it shows

- **Properties.** The Roof section's Structure switch, off by default; on, it stores the defaults and shows Purlins (0 to 3), Spacing, Colour (Wood, Dark) and each kind's width and depth. Each change is one `setRoofStructure` and one undo step; a value out of range toasts the reason.
- **3D and `look`** (`packages/editor/src/view3d/structure-faces.ts`), whenever it is on, with the Roof switch on or off: each member a box in the `wood` or `dark` slot's shades, its top under the lowest of the roof's planes (a ridge beam's or hip rafter's top split along the crease), drawn 1 mm inside its true outline so a wall's clipped top, a gable wall's inner face or the slab's underside wins where they meet.
- **Sections**, on screen and on paper (`section-members.ts`): a member the line crosses is cut, dark like the walls; the members past it draw as outlined boxes, far to near with the rest.
- **Not on the plan.**

## Claude's tools

`set_ceiling` takes `structure`: `false` removes it; an object changes the fields it names (the row's own names) over the roof's structure, or over the defaults on a roof without one. With other roof values in the same call, both go as one edit, the roof first, so a shape and a structure can be set together. `get_drawing`'s `roof` lists `structure`, as stored, only when it is on.

## Limits

Out: placing or moving one member by hand; members fitted against pieces (but for the drop), decks or headroom; trusses, collar ties and struts as part of the structure (a collar tie stays a Beam piece); a different spacing or size per slope; the structure on the plan; members over the overhang.

## At levels

Floor only in effect: the members hang under the roof, over every level, and draw the same whichever level is shown; a piece on a platform or a loft may meet them, since fit doesn't see them; a hung piece dropping to fit there stops under them, its elevation still from its surface.
