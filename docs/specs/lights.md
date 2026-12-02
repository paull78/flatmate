# Lights and fans

Lights are pieces of the catalog, placed, moved and sized like any other ([furniture.md](furniture.md)). This document covers what is particular to them: the light families and which kinds a light switches to, the kinds and their presets, the fan rule, how they look in 3D and on the plan, the palette, and Claude. Light in the 3D scene, switches and wiring are not drawn.

## Families

A kind's `light` column names its family, null for every other kind. The rules below read the column, never a list of kinds.

| Family | Kinds |
|---|---|
| `"ceiling"` | Ceiling light, Globe pendant, Dome pendant, Linear pendant, Track light |
| `"fan"` | Ceiling fan |
| `"wall"` | Wall light, Candle sconce |
| `"floor"` | Floor lamp, Tripod lamp |

A light switches kind only with a light of the same family, keeping its place and width (a Globe pendant to a Dome pendant), and no other piece switches to or from a light (`kindsSwitchable`).

## Kinds and presets

Every light is an ordinary piece: placed, it goes into every layout at one place, and it can be made an exception in a layout ([layouts.md](layouts.md)). A ceiling light's or fan's elevation is `"ceiling"`: its top is against the lowest thing over its footprint (the ceiling or roof, a loft's underside, or a beam's, even one only partly over it), and its height is how far it hangs down. It follows beam edits ([roofs.md](roofs.md#beams-and-collar-ties)). The first preset is the kind's default.

| Kind | Outline | Presets | Elevation |
|---|---|---|---|
| Ceiling light | round | Flush Ø 0.35, h 0.12 · Large Ø 0.60, h 0.12 | `"ceiling"` |
| Globe pendant | round | Globe Ø 0.30 · Large globe Ø 0.45, each h 0.80 | `"ceiling"` |
| Dome pendant | round | Dome Ø 0.40, h 0.80 · Small dome Ø 0.25, h 0.70 | `"ceiling"` |
| Linear pendant | rectangle | 120, 90 and 150 (its length in cm) × 0.10, each h 0.80 | `"ceiling"` |
| Track light | rectangle | 120, 60 and 200 (its length in cm) × 0.10, each h 0.15 | `"ceiling"` |
| Ceiling fan | round | Standard Ø 1.32 · Small Ø 1.07 · Large Ø 1.52, each h 0.40 · Low profile Ø 1.32, h 0.25 | `"ceiling"` |
| Wall light | rectangle | Wall light 0.12 × 0.12, h 0.22 | 1.70 |
| Candle sconce | rectangle | Single 0.15 × 0.18 · Double 0.35 × 0.18, each h 0.35 | 1.60 |
| Floor lamp | round | Standard Ø 0.40, h 1.60 | the floor |
| Tripod lamp | round | Tripod Ø 0.55, h 1.55 | the floor |

A light hung 1.20 m or more over its surface takes no free floor and blocks no use zone, as any hung piece ([furniture.md](furniture.md)). A wall light is a wall-hung piece: the contact snap turns its back to the wall it touches, and nothing ties it to the wall. A floor lamp stands like any piece: it takes free floor, lies inside one room or deck, and lands on a platform under it.

## The fan rule

A ceiling fan's bottom is at least `FAN_HEADROOM`, 2.10 m, above the top of the surface it stands on: the floor, a platform or a loft (I27 in [domain.md](domain.md)). The rule reads the `"fan"` family. It is a rule of the drawing, so every edit that would break it is refused: placing or moving a fan, making it taller, lowering the ceiling, adding a loft or moving a beam over it. The Object tool's ghost is red where it would be refused (`footprintFit`'s reason `"headroom"`). The refusal gives the height the blades would have and names the fan's presets that would fit at the same place, worked out from its presets: "Ceiling fan's blades need 2.10 m above the floor; in Layout they'd be at 2.00 m. Low profile fits." Under a 2.40 m ceiling a Standard fan (2.00–2.40) is refused and a Low profile one (2.15–2.40) fits. No fan fits under a loft at 2.15 m, whose underside is at 2.03 m.

## In 3D

No light gives off light. A ceiling light or fan hangs a thin metal stem from its top to what is over its centre ([view3d.md](view3d.md)): the ceiling or roof, a loft's underside, or a beam's underside (`stemTopOver`). A light dropped by a beam its centre is clear of keeps a rod up to the ceiling; a Linear pendant hangs one from each cord. The Globe's and Dome's bodies, the fan's blades and the tripod's legs are faces of their own over their parts, which a section's cut keeps, in the same colours.

| Kind | Body |
|---|---|
| Ceiling light | a white diffuser its full width under a small metal base, Ø 0.12, so from above it reads white |
| Globe pendant | an opal sphere as wide as its outline at the bottom of its height, a cord and a canopy |
| Dome pendant | a half-sphere bowl as wide as its outline at the bottom of its height, open at the bottom, dark outside and white inside, a cord and a canopy |
| Linear pendant | a slim dark bar over a thin white diffuser strip at the bottom of its height, two metal cords a sixth of its length in from each end, and a small metal canopy on each |
| Track light | a metal rail along its length with a dark spot under it at each spot |
| Wall light | a white cylinder its full height on a small metal back plate |
| Candle sconce | a metal back plate and arm, a metal holder, a white candle and a small linen shade; two of each on the Double (0.30 m wide or more) |
| Floor lamp | a dark base disc, a metal stem and a linen drum shade at its top |
| Tripod lamp | three wood legs of their own faces, splayed from near its rim at the floor to under a linen drum |
| Ceiling fan | a white bowl under a metal hub, five pitched wood blades of their own faces, a downrod to its stem |

## On the plan

A light is the trade's symbol: a circle with a cross through it, inside its outline; a track is a line along its rail with a circle at each spot; a Linear pendant is a line along its length with a circle and cross at each cord; a fan is five blades round a hub. A track has a spot every 0.40 m of its length, from two to eight (`trackSpots`), and a Linear pendant's cords are a sixth of its length in from each end (`linearCords`), the same on the plan and in 3D. Wholly above the cut a light draws its outline as any piece does, dashed, or every other side of a round one ([furniture.md](furniture.md)), and keeps its symbol inside it in thin solid lines: the one piece whose symbol shows above the cut, on the placed piece, the Object tool's ghost and a flip alike (`aboveSymbol`). Across the cut it draws as any piece.

## The palette

The lights sit in the Basic group after the clock. Quick add also finds them by these words:

| Kind | Aliases |
|---|---|
| Ceiling light | ceiling lamp, downlight, flush light |
| Globe pendant | globe light |
| Dome pendant | dome light, hanging light |
| Linear pendant | linear light, island light, bar light |
| Track light | track, spotlights, spots |
| Ceiling fan | fan |
| Wall light | wall lamp, uplighter |
| Candle sconce | sconce |
| Floor lamp | standard lamp, floor light |
| Tripod lamp | tripod |

No light takes the bare word "lamp": "lamp" lists the Floor lamp and the Tripod lamp by their labels first.

## Claude

Claude places and sizes lights with `place_object` and `set_size`, by kind and preset (a preset named by its size takes its whole size: the Track light's are "120 × 10", "60 × 10" and "200 × 10", the Linear pendant's "120 × 10", "90 × 10" and "150 × 10"), and `get_drawing` lists a ceiling light or fan with its `"ceiling"` elevation. `place_object`'s description states the fan rule, and a refused fan gets the same sentence people see ([mcp.md](mcp.md)).

## At levels

- **Floor lamps** stand on the floor, a platform or a loft like any piece, at the loft only when asked; one on a loft takes no free floor from the room under it.
- **Wall lights** hang at their elevation above what they stand on.
- **The fan rule** is measured from the top of the surface the fan stands on: a fan on a loft needs 2.10 m above the loft's top, one on a platform above the platform's.
- **Hung lights** hang from the lowest thing over them above their surface's top: a loft's or a beam's underside, else the ceiling or roof. A light on a loft never hangs from a beam under the loft.
