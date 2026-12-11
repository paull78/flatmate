# Furniture: use zones, built-in units, options and colours

What a piece needs around it and how it is dressed: use zones, built-in units opening into a table, desk or bed, object options and colours. The pieces themselves, their kinds, sizes and placing are in [furniture.md](furniture.md).

## Use zones

A use zone is the free floor a piece needs on one side. It warns and never refuses ([warnings.md](warnings.md)).

**Data.** A configuration's `zone` is the depth, or null for none (a closed built-in unit, a folded table, a lift bed up); a depth of 0 or less reads as none. A placement stores, per layout, `sides` (four flags, copied from the kind by `defaultSides`) and `zones`: twelve flat keys, `frontDepth`, `frontStart`, `frontEnd` and the same for back, left and right (`packages/domain/src/use-zone.ts`). A side's three keys are all null, meaning the kind's default, or all numbers: a depth and two insets from the side's corners, front and back from the left corner, left and right from the back corner.

**Reading.** `zoneExtent(doc, placement, side)` is the one rule: null when the side is off or the configuration has no zone; else the stored entry, else the configuration's depth with the kind's `zoneDefaults`. Defaults run the whole side, except: a bed's left and right start 0.45 m from the head, a desk's front is 0.70 m long and centred, and an open Murphy bed's front is inset 0.10 m at each end (`MURPHY_MATTRESS_INSET`). Insets that leave less than 0.10 m of the side (`MIN_ZONE_SIZE`) shrink in proportion when read (`clampInsets`); the stored numbers stay.

**Commands.** `setZoneSides` sets one placement's four flags. `setZoneExtent` sets one side's depth and insets, or null for the default. It refuses a depth under 0.10 m or over 10 m, a negative inset, and insets leaving less than 0.10 m of the side in the current configuration. Both act on one layout and are allowed in any configuration.

**The front zone of an `ell` piece** is one zone of two strips at one depth, one in front of each inner edge, meeting at the inner corner (`packages/domain/src/ell-zone.ts`). `frontStart` trims the left strip from the left arm's front end and `frontEnd` the back strip from the back arm's right end. It draws as one outline. A piece in either strip blocks it once. An `ell` piece blocks other zones by its arms, so its empty quarter stays free.

**What blocks a zone** (`clearanceWarnings`, `domain/src/queries/clearance.ts`): a piece of the layout or a wall body overlapping it in plan and in its height band, or a low roof ([headroom.md](headroom.md)). A piece counts by its rectangle, an `ell` piece by its arms: a round table's empty corner still blocks. A seat never blocks a zone of a piece you sit at, a rug blocks none, and a zone never warns against its own piece. The band and the cut at a deck's edge are in [levels.md](levels.md).

**Editing on the canvas.** A selected piece shows its zones as faint dashed outlines. Each active zone has a "×" chip and each inactive side a "+" chip, where the current configuration has a zone (`view/zone-chips.ts`); a click toggles the side. A zone at least 32 px deep and long on screen (`ZONE_HANDLES_MIN_PX`) shows a depth handle and two end handles. A drag moves that edge flush to a wall face or another piece's face within the tolerance, else by whole snap steps, with Ctrl to the centimetre (`zoneDragExtent` in `snapping/zone-drag.ts`), and commits one `setZoneExtent`. Properties shows a switch per side where the configuration has a zone, Claude uses `set_zones`, and exports draw no zones.

## Built-in units

Three kinds share `family: "builtIn"` and the configurations `folded` (Closed) and `down` (Open): `builtInTable`, `builtInDesk` and `murphyBed`. Closed is the cabinet against the wall, with no zone; open is the cabinet plus what comes out, with a front zone. The Built-in unit card places a built-in table.

- Properties shows Kind as "Built-in unit", read-only, and **Opens into**: Table, Desk or Bed (each kind's `opensInto`). It sends `setObjectKind`, in every layout. Width, depths and configurations stay, and so do each placement's sides and stored zones; heights become the new kind's.
- The stored height is the cabinet's (1.60, 1.40 and 2.24 m). The open table and desk are sat at, and a seat tucks under the open configuration only.
- A piece that opens can't be lowered and gets no Height field while placing.
- Claude: `set_options`' `opensInto` and `set_configuration`.

## Object options

A kind's `options` column lists the per-object switches it takes (`packages/domain/src/options.ts`). An object stores the ones that are on as a flat record of `true` keys, `options`, absent when none is on. One command, `setOption { objectId, option, on }`, refuses an option the kind doesn't list. Any kind switch drops them all; a duplicate copies them. Properties shows a field per listed option under Name. Claude sets them with `set_options { object, opensInto?, computer?, roundChairs? }`, several as one edit: a kind switch first, then each option, a refused one leaving all undone ([mcp.md](mcp.md)).

| Option | Kinds | Effect |
|---|---|---|
| `computer` ("With computer") | desk, desk with chair | a monitor, keyboard and mouse on the top, on the plan and in 3D (`computerGear` in `view/computer.ts`); drawn only, never fitted |
| `roundChairs` ("Round chairs") | chair, desk with chair, the two tables with chairs | round chairs: [seating.md](seating.md) |
| `leftEntry`, `hooks` | winder stair, rung ladder | [stairs.md](stairs.md) |

## Colours

A piece may have one colour, on its kind's main material: a sofa's fabric, a table's top, a bed's frame, a wardrobe's body. Its other parts keep their fixed colours, and a table's or desk's chairs keep theirs. The kind's `material` column names the material (`packages/domain/src/colours.ts`):

| Material | Kinds |
|---|---|
| fabric | sofas, sofa bed, corner sofa, armchair, mattress, rugs |
| wood | beds with frames, cot, tables, desks, the table and desk sets, wardrobes, chest of drawers, nightstand, chair, stool, bench, storage chest, shelf, TV unit, vanity unit |
| painted | built-in units, Murphy bed, kitchen modules, oven column, wall cabinet, tall pantry, washing machine, glass cabinets, wall unit |
| metal | fridge, dishwasher, range, cooker hood |

Bathroom ceramics, plants, lights and the fan, fireplaces and stoves, heaters, stairs, the wheel well, the beam, the custom boxes and the wall-hung decor take none. The colour is the object's optional `colour`, `#rrggbb` in lower case, absent for the kind's default; it is one of the object's own fields, so every layout shows it. One command, `setObjectColour { objectIds, colour }`, sets or clears (null) the colour of several objects at once, all or none, refusing a bad format ("A colour must be #rrggbb, in lower case") and a kind with no material ("A Washbasin takes no colour"); `placeObject` takes a `colour` for a new piece. A kind switch keeps the colour when the new kind has a material and drops it otherwise; a duplicate copies it. The plan and the PDF don't show it: pieces fill white. 3D draws it ([view3d.md](view3d.md)).

Properties shows a Colour row in the Object section for a kind with a material (`properties/colour.ts`), a summary row like a finish's: a swatch and "Default", the swatch's name, or "Custom #rrggbb". Opened, it offers Default and the material's swatches, then Custom, the browser's picker beside the typed hex (`ColourField`). Each change is one command; a colour too near the selection blue toasts "Too close to the selection colour: pick another blue" and changes nothing. The swatches, by material: fabric (White, Oat, Light grey, Charcoal, Navy, Sage, Mustard, Terracotta, Blush), wood (White, Light oak, Oak, Walnut, White-washed, Black stained), painted (White, Cream, Light grey, Anthracite, Sage, Navy, Black), metal (White, Steel, Black, Brass); every White is `#f8f7f3`, in `PIECE_SWATCHES` (`packages/editor/src/colours.ts`).

## At levels

- **Use zones** start at their piece's surface and stop at the edge of its deck ([levels.md](levels.md)).
- **Colours** are the same at every level: a piece on a platform or a loft takes one as on the floor.
