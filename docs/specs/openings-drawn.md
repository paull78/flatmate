# Openings: on the plan and in 3D

How each kind of opening draws on the plan and in 3D, and a window's dressings (sheers and shutter boxes). The data, the kinds, fit, heights, swings, the Opening tool and Properties are in [openings.md](openings.md).

## On the plan

`openingsLayer` (`packages/editor/src/view/openings-layer.ts`) draws each opening the viewed level shows. The symbols are `openingPrimitives` in `view/opening-symbols.ts`, with parts and constants in `view/opening-parts.ts`.

Line weights (`PlanStyle.openingWeights`):

| Weight | Canvas | Paper | Mainly for |
|---|---|---|---|
| `frame` | 1.25 px | 0.25 mm | frames, leaves |
| `line` | 1 px | 0.18 mm | wall-face lines, glass, dashed boxes, jambs |
| `hair` | 0.75 px | 0.13 mm | arcs, the threshold, sash lines |

Two levels of detail. `openingsDetailed(style, zoom)` is true when a 0.06 m frame (`FRAME_M`) is `openingDetailFrom` wide in the picture's units: 4 px on the canvas (about 67 px per metre), 1 mm on paper (1:50, not 1:100). `look` and project cards always draw the simple level. Simple: a leaf is one line (two faces when glazed). Detailed: frames inside `width`, clamped to a thin wall's thickness (`jambOf`), leaves in outline 0.04 m thick (`LEAF_M`), a window's sash lines, and lever handles on a door's leaf. A leaf hangs at the same point at both levels. The glass line is blue on the canvas and ink on paper.

A `fromFloor` opening on a floor wall first shows its room's floor through its span and a threshold line (door spans: [finishes.md](finishes.md)). Then:

- **Swing door.** A leaf perpendicular to the wall from the hinge end and a quarter arc. The leaf hangs 0.04 m inside the span (`REBATE_M`, the frame's rebate), so its length is the width minus 0.08 m. A detailed frame is rebated at the opening side's face and 0.06 m wide behind it, through the wall's thickness.
- **Double door.** Two leaves of half the clear width, hung at both ends on the `side` face, each with its arc.
- **Sliding door.** The leaf along the `side` face across the span, and a dashed box the leaf's size past the `hinge` end on that face (`parkedBox`). The plan draws it no frames.
- **Pocket door.** Plain jambs with no stop; the jamb at the `hinge` end is split on the wall's axis by the slot. The leaf parks in the wall on its axis, one width past that end, as a dashed box.
- **Folding door.** An accordion folded at the `hinge` end inside the frame: one fold per 0.13 m of width, at least two, in a stack 0.10 + 0.11 x width long (`foldedLength`) and 0.15 m deep, centred on the `side` face (`foldCorners`). A dashed line runs across the rest of the span, where the door closes.
- **Sliding glass door.** Drawn closed, with a window's square frame blocks: two glazed sashes from inside each frame to 0.025 m past the middle, on tracks 0.02 m either side of the wall's axis.
- **Fixed window.** The span cleared, a line on each wall face and a glass line on the axis. Detailed: 0.06 m square frame blocks and two sash lines.
- **Casement and two-leaf window.** The fixed window plus one leaf at `hinge` (casement) or two half leaves, each with its arc, toward `side`. The leaves hang at the frame's face, half a frame off the wall's axis (`sashFace`).
- **Open passage.** Jamb lines and a dashed line along each wall face for the lintel above the cut.
- **Curtain.** Jamb lines and a wave across the whole span, 0.06 m off the `side` face (`CURTAIN_OFF`), 0.03 m in amplitude with a 0.10 m period (`curtainOffset`).

An opening wholly above the level's cut draws its span's outline across the solid wall, dashed, with no leaf, swing or glass (`openingAbove`).

## In 3D

`openingFaces` in `packages/editor/src/view3d/opening-faces.ts` lists what stands in each opening. Swing, double, sliding and folding doors stand open; the sliding glass door and the windows are closed. Each has one pose in every layout. An opening under 0.10 m tall is not drawn (`MIN_GAP` in `view3d/items.ts`). The 3D view's general rules are in [view3d.md](view3d.md); sections draw an opening as glass or a doorway by `hasGlass` ([sections.md](sections.md)).

- **Frames.** A `framed` kind has a block on both jambs and the head, a window also on its sill: 0.06 m, or the wall's thickness if thinner, as deep as the wall, inside the stored width and range. A To ceiling window with a sloped top has no blocks: its frame lies between its outline and the outline inset by the frame, and its pane is the inset, at the wall's middle; one too small for the inset draws its pane alone. Spans are kept to the wall's clear span (`keptSpan`). Under 0.20 m of span or height (`MIN_FRAMED`) there is no frame or leaf, only a pane where the opening has glass.
- **Swing and double door.** Leaves 0.04 m thick, open at 90 degrees from the frame's rebate, on the `side` face, their top one frame under the head. A swing leaf is the span minus 0.08 m long; a double door has two of half that. Under a slope a full wall's opening faces are cut under the ceiling like the wall: a leaf swinging toward a lower ceiling is drawn cut on the slope and capped there, never through the roof.
- **Sliding door.** The leaf parked in the plan's dashed box, the opening's full width and height.
- **Pocket door.** Frames only. **Open passage.** The hole only.
- **Folding door.** The plan's zigzag stood up as thin sheets from the bottom to one frame under the head, in the joinery's lit and shaded tones by turns.
- **Sliding glass door.** Two closed glass panels on the plan's tracks. **Fixed and casement window.** One pane. **Two-leaf window.** A middle post between two panes.
- **Curtain.** Pleats through the plan's wave, from 0.02 m above the bottom to a 0.04 m square rod at the head. The rod reaches 0.10 m past each jamb and stops at the wall's clear span.
- **Glazed leaf.** A frame one frame wide around a pane seen from both sides; solid where that leaves no room.
- A leaf belongs to its wall's faces, so it hides with that wall.
- **The wall's hole** for a To ceiling window with a sloped top is a slot up to the wall's top, its jambs stopped at the top line, and the wall above that line comes back as one convex piece per stretch of the line and per band of each side, cut under the ceiling (`view3d/wall-lintels.ts`), with a sloped soffit across the wall under each sloped stretch. A level To ceiling window is a rectangle in 3D. `Opening3d.head` carries the top line on the wall's centre line, absolute.

## Window dressings

A kind with `dressings` may carry a sheer curtain (`sheer`: "glass" hangs to the sill, "floor" to the wall's bottom) and a roller-shutter box (`shutterBox`). Another kind refuses them ("A door takes no sheer curtain or shutter box"), and switching a dressed window to such a kind drops them. A To ceiling window carries neither.

- They hang on the room side (`roomSideOf` in `packages/domain/src/queries/dressing.ts`): the face toward a room when the other side has none, else the opening's own `side`.
- `dressingOf(doc, openingId)` gives the box and the curtain to every view. The box is the window's width, 0.12 m deep (`SHUTTER_BOX.depth`), from the head to 0.25 m above it. The curtain hangs 0.06 m (`SHEER.off`) in front of the face, or of the box, from 0.05 m (`SHEER.rail`) above the head, or from the box's top.
- Plan: the box as a dashed outline, the curtain as a wavy line; the curtain is dashed too when its window is above the cut.
- 3D: the box as a joinery block; the curtain as cream strips 0.06 m wide with 0.04 m gaps, so the glass shows between them.

## Limits

- A leaf is only drawn. A parked sliding leaf can cover a neighbouring opening or run past its wall's end.
- Glass is see-through and tinted at one opacity, and casts no shadow ([view3d.md](view3d.md)); a curtain's strips are opaque.
- No sheer or shutter box on a door or doorway ([openings.md](openings.md#limits)).

## At levels

An opening is drawn at the level that shows it ([openings.md](openings.md#at-levels)).

- **Floor through the span.** A door on a loft's wall has no door span, as a loft has no rooms. In 3D its threshold shows the deck's top in its finish.
- **Dressings.** `roomSideOf` tests the floor's rooms under the window, whatever its wall stands on, so a dressed window on a loft's wall usually takes its own `side`. A "floor" sheer there ends at the loft's top.
