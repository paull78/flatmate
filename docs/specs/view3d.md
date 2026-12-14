# The 3D view

The 3D view shows the drawing; the plan edits it. This document covers what the view is, its camera and panel, how faces are built and drawn, walls, pieces' parts, decks in short, Claude's `look` in 3D, and how the view is tested. Openings in 3D are in [openings.md](openings.md), finishes and patterns in [finishes.md](finishes.md), the roof in [roofs.md](roofs.md), the ground and the trailer in [surroundings.md](surroundings.md), stairs in [stairs.md](stairs.md), guards in [guards.md](guards.md), the plan's renderers in [rendering.md](rendering.md).

## What it is

- **Read-only.** Clicks and drags in the panel never reach the plan; nothing is selected in 3D. Pieces and decks selected on the plan draw in the selection blue.
- **Built from plan shape and height range.** Rooms' floors, each wall's mitred outline and range, each opening's range (`openingRange`) and a To ceiling window's top line (`openingOutline`), decks, guard runs, and each piece's drawn shape, pose and range in the viewed layout. Nothing is stored for 3D.
- **Per viewer.** `View3dState` in `packages/editor/src/view3d-state.ts` holds the panel size and visibility, the roof and loft switches, the lighting settings, and the camera's view (`yaw`, `tilt`, `pivot`, `zoom`, `projection`), starting as `CLOSED_3D`, never synced, saved or undone.
- **Plain data first.** `view3dItems` (`view3d/items.ts`) turns the document into `Item3d` values (`floor`, `wall`, `deck`, `guard`, `piece`, in `view3d/types.ts`); `faces3d` (`view3d/faces.ts`) turns each into faces. The panel and project cards draw them with WebGL2, Claude's `look` with `raster3d`, through one camera uniform (`view3dUniform`). `raster3d` gives a sample on an edge two triangles share to exactly one of them (the top-left rule, the edge worked out in one fixed order), so no crack shows along a seam.
- **Finishes.** The panel follows the viewer's Finishes switch ([finishes.md](finishes.md)). A project card's 3D (`cardFrame3d`) always shows finishes, selects nothing, has no ground or background, and draws a trailer only on wheels ([cards.md](cards.md)).
- During the Day/Night flip ([layouts.md](layouts.md)) pieces take the plan's tweened poses; a piece in one layout only shows until the middle of the flip, or from it.

`view3d/` paths are under `packages/editor/src/`; `triangles3d`, `raster3d` and `view3dUniform` are in `packages/render/src/`.

## The camera

One camera (`camera3d` in `view3d/camera3d.ts`) is built from the framed box and a view: **yaw** (counter-clockwise from +x; 225 south-west), **tilt**, **pivot** (the plan point it turns round, on the plane at half the box's height, inside the box; null for the centre), **zoom** (1 the whole house) and **projection**. Everything draws in perspective, 35° across (`FIELD_OF_VIEW`), tilt 17.5° to 90°, so no ray climbs; orthographic is for tests and frozen pictures. It starts at `DEFAULT_VIEW` (225, 35, centre, zoom 1).

**Frame and zoom.** The box runs from the floor to the highest ceiling round every wall (`shellBounds`); its sphere (`frameSphere`) just fits the view at zoom 1, pulled back with surroundings ([surroundings.md](surroundings.md)), so turning never zooms. Zoom brings the eye toward the pivot, no nearer than the sphere's radius plus the pivot's offset (`maxZoom`): all drawn stays in front of the eye. The near plane is at least 0.25 m out. Without walls nothing draws.

**The cutaway.** No ceiling. A wall with a room on one side hides while the eye is past its outer face's plane (`hiddenWalls`); edge-on stays, straight down none hides. Dividers and free walls always draw. The Roof switch hides none ([roofs.md](roofs.md)).

## The panel

`View3dPanel` (`packages/web/src/panels/View3dPanel.tsx`) has two sizes, `View3dState.size`:

| Size | Where | How big |
|---|---|---|
| `corner` | floats over the plan's bottom-right, above the dock | `min(420px, 45% + 24px)` wide, `min(340px, half the stage above the dock)` tall |
| `split` | docked in the strip under the plan | the dock's height: 0.46 of the stage, 0.74 with Larger |

With a section open in the strip too, the two sit side by side: the section takes 0.20 to 0.80 of the width (0.56 at first), and Swap changes sides (`frames-state.ts`; the strip is in [sections.md](sections.md)). The title bar holds the Surroundings and Lighting menus, the Roof and Lofts switches (when they apply), turns, corner or dock, Swap and Larger when docked, and Close. A closed panel leaves a "3D" chip. The picture fills the panel at the shorter side's scale (`fitView3d`).

**Gestures.** A drag orbits round the pivot, 0.4° a pixel. A pinch or Ctrl/⌘ with the wheel zooms at the cursor's point on the pivot's plane. The wheel and a middle drag slide the pivot. The panel sends pixels (`orbit3d`, `zoom3d`, `pan3d`); the editor owns the maths. A tooltip names the gestures. A double-click returns to the whole house; opening a drawing resets zoom and pan.

**Lofts.** Off, the switch hides every level above the floor with what stands on it (`withoutLofts`); platforms stay.

**Keys** (`view3dKey`), never with Ctrl or Cmd: `3` shows or hides the view; `Shift+3` (or `#`, `£`) switches corner and split; `[` and `]` turn the yaw 90 degrees, while open, Alt allowed.

**Renderer.** WebGL2 only (`packages/web/src/view3d-renderer.ts`); without it the panel says "The 3D view needs WebGL2". The frame is `{ scene, view, size }`; the scene keeps its identity while only the view moves and no wall hides or shows, so triangles are built once per scene.

## Faces

A `Face3d` is a flat ring with holes, a colour, its owner (`itemKey`, as `wall/<id>`), optional `lines`, and `outline: false` to leave out its outline.

- **Wound from outside.** Every builder lists every side of its solid, counter-clockwise seen from outside, through `orient(points, n)` in `view3d/prism.ts`, stating the outward normal it means. `triangles3d` winds each triangle as its face, and both renderers cull back faces. Nothing depends on the camera or is sorted.
- **No bottom faces.** Prisms and slabs list sides and top only: the camera always looks down.
- **Depth.** A depth buffer hides what is behind. Fills are pushed back by `FACE3D_POLYGON_OFFSET` (`render/src/shaders3d.ts`), so edges draw on top, in `#6f6d68`.
- **Shading.** Flat colour per face: the top shade facing up, else lit or shaded by its direction to the light (`sideShade`). The material's base shades stay fixed. A face turned toward the chosen sun is marked sunlit, and cast shadows darken only those faces (below).
- **Glass.** A face in the glass colour is marked `glass` (`sceneFaces`): drawn after the fills and edges, far to near by its triangles' centres (`sortGlass` in `render/src/glass-order.ts`), depth-tested but never writing depth, blended at `GLASS_OPACITY` 0.35 over what lies behind. Every glass kind is see-through: windows, glazed doors and leaves, the sliding glass door, roof and balcony windows, Glass guards and Glass handrails. Glass casts no shadow.
- **Ties.** A panel (a door front, a handle, a hob ring) stands 0.5 mm off its face, 0.25 mm more for each panel it overlaps. A pattern sits 1 mm above its floor (`patternLift`).

## The sun

The sun button opens the **Lighting** menu with **Shadows**, **Sun direction**, **Sun height**, and **Roof casts shadows**. Shadows start on, with the sun at 315° (northwest) and 55° above the horizon. Direction is clockwise from drawing north. Height is 5° to 90° above the horizon. Drag either slider, or use its arrow keys, to move the shadows as you adjust the angle. Enter an exact angle in its degree field. Turning the camera leaves the sun in the same place. Turning shadows off keeps the angle and roof settings. Project cards use the fixed preview sun.

- **What casts.** Walls cast even when the cutaway hides them, along with pieces, decks, guards and the trailer. The Lofts switch off takes its levels out of the casters. The ground receives shadows. Glass and the ground cast none.
- **Roof casts shadows.** Off by default. This switch includes the roof covering and its framing in the shadow map, independently of the Roof button that draws the roof. Under a flat ceiling, the enclosed floor rooms cast from ceiling height. You can look into a room with the roof's shadow in place.
- **How.** A sunlit point with something between it and the sun draws at 0.8 of its colour. A face's own lines shade with it, while outlines keep their edge colour. The 2048² shadow map is drawn from the sun in both renderers. WebGL redraws the map when the sun or the casters change. The edges are hard.

`sceneFaces` (`view3d/scene-faces.ts`) gives floors, the walls not hidden, decks, guards and pieces, then the roof when shown (its roof windows with it, [roofs.md](roofs.md#the-roof-in-3d)) and the trailer. The ground is drawn apart, first.

## Walls in 3D

A wall is its mitred plan outline ([walls-rooms.md](walls-rooms.md)) raised from its bottom to its top as one holed solid (`wallFaces` in `view3d/wall-faces.ts`). Along the wall and up it is a grid cut at every opening's ends, sill and head; a cell is wall where no opening covers it. A To ceiling window with a sloped top is a slot up to the wall's top in the grid, and the wall over its top line comes back as convex pieces ([openings.md](openings.md)):

```
   top  ┌────┬────┬─────┬────┐
        │ ■  │ ■  │  ■  │ ■  │
  head  ├────┼────┼─────┼────┤
        │ ■  │door│ win │ ■  │
  sill  ├────┼────┼─────┼────┤
        │ ■  │    │  ■  │ ■  │
 floor  └────┴────┴─────┴────┘
```

The long sides are the traced boundaries of the wall cells, with jambs, sills under windows and a threshold under a door in its floor's colour. Openings are kept to the wall's clear span (`wall-spans.ts`), so none reaches into a corner; one under 0.10 m tall is not cut. Long sides draw in their finishes' bands ([finishes.md](finishes.md)); under a slope a full wall is cut under the roof's planes ([roofs.md](roofs.md)).

**Joint caps.** At a joint of three or more walls, the share held by a shorter wall is empty above its top. Where a wall's share sits below both of its neighbours in `jointOrder`, the lower neighbour carries it as a cap from the shorter wall's top to its own (`jointCaps` in `view3d/joint-caps.ts`; a tie goes to the lower wall ID). Tops are compared at the joint (`wallTopAt`). A cap is part of its owner's `WallItem.caps`, drawn and hidden with it (`capFaces` in `view3d/cap-faces.ts`): the cap face lying in one of its owner's long sides takes that side's bands and pattern, as [finishes.md](finishes.md) says, and its other faces the wall's grey. An L joint has no caps.

**No seams.** `wallSeams` (`view3d/wall-seams.ts`) runs on the faces a scene shows, so a split wall, plain or in one finish, or a cap over a partition, reads as one flat wall:

- a wall face wholly covered by wall faces in its plane facing the other way lies inside the solid and draws no outline;
- the stretch of outline two shown wall faces share, in one plane, of one colour, facing the same way, is not drawn.

A wall's own faces take part: those in the plain wall or selected colours, and those in a shade of a finish the scene's walls show (`finishedShades` in `view3d/scene-faces.ts`). Two halves in different colours keep the line between them. Frames, leaves and glass, pieces, decks, guards and the trailer keep every line, as do real corners, edges between colours and back-to-back faces.

## Pieces' parts

The box stays the rule: fit, collisions, zones, headroom and selection see only the box or drawn shape; parts are a picture inside it. `faces3d` draws a stair's body ([stairs.md](stairs.md)), else a kind's own faces (plants, the clock, the washing machine, taps, the ceiling fan's blades, the tripod lamp's legs, the globe and dome pendants' bodies: `ownFaces`), else its parts (`partSolids` in `view3d/parts/solids.ts`).

- **The table.** `APPEARANCE` (`view3d/parts/index.ts`) maps every live furniture kind to `(config, w, d, h, options, arms, stem) → Part[]`. A kind without an entry is one plain box.
- **Stems.** A smoke way (a wood stove's pipe, a fireplace's stack) and a ceiling light's or fan's rod run from the piece's top to `stemTop` on its 3D item. A smoke way's goes through any loft and beam to the ceiling or roof over its centre, and with the Roof switch on through the roof to a cap ([fireplaces.md](fireplaces.md)). A hung light's ends at the underside of the lowest deck or beam over its centre above its top, else the ceiling or roof over its centre. A stem is drawn, never a solid, and takes no part in fit. Under a slope a hung piece's top is the lowest point over its footprint, so its stem reaches the roof over its centre.
- **Parts.** An upright prism: a `box`, a 12-sided `cylinder` inscribed in its box, the piece's own `outline`, or a convex `ring`, built in the piece's local frame (`view3d/local-frame.ts`: x across, y from the front at −d/2 to the back, z up from its bottom). Parts are convex by convention.
- **Sizes by rule** (`parts/sizes.ts`). Legs, frames, arms, plinths and worktops keep a real size capped by a share of the box (`capped`), at every size and every step of the flip; tops, seats and cushions span the rest. A repeated part is counted from the size (`countOf`), at most 8 (`MAX_REPEAT`).
- **Shared with the plan.** `sofaArm`, `sofaSeats` and `bedPillows` (`view/piece-counts.ts`), and the domain's `MURPHY_MATTRESS_INSET`.
- **Configurations.** Parts depend on the configuration: a closed Murphy bed is a cabinet, an open one lies out on two front legs. During the flip the target's parts are rebuilt each frame in the tweened box.
- **One box.** `block`, `roundBlock`, `cornerBlock`, `wheelWell` in `plain`; `beam` in `wood`; `rug`, `roundRug` in `linen`.
- **Sets.** A table or desk with chairs draws the table's parts and each chair's own ([seating.md](seating.md)). The round chair is four legs under a cylinder seat, with a back of five short pieces along a curve.
- **No piece reads another.** A table's legs may cut a chair tucked at a corner, and a shelf over a desk may meet its monitor.
- **Face budget.** At most 150 faces per piece at any size up to 10 m; 150 × (1 + chairs) for a table or desk with chairs.

**Colour.** Each part has a slot, three shades (top, lit, shaded) in `STYLE_3D.slots` (`view3d/style.ts`). Tops: `wood` `#d6b88f`, `dark` `#4d4945`, `fabric` `#9db09a`, `linen` `#f3e7d3`, `laminate` `#f8f7f3`, `metal` `#bcc1c6`, `ceramic` `#f5f5f2`, `plain` `#f4f3f0`, `flame` `#f2a33a`, `well` `#1d1c1b` (a stair from below's dark panel, [stair-below.md](stair-below.md)). Every slot's top stays more than 14 apart from the floor, a deck's top, the selection blue and the background. A selected piece draws all its parts in the selection blue.

**A piece's colour.** A coloured piece ([furniture-use.md](furniture-use.md#colours)) draws its own parts in its material's slots in the colour's shades: `fabric` paints the `fabric` and `linen` parts, `wood` the `wood` parts, `painted` the `laminate` parts, `metal` the `metal` parts. The colour is the top; lit and shaded are 0.891 and 0.776 of it, the slots' ratios (`pieceShades` in `packages/editor/src/colours.ts`). Its other parts keep their slots, and a set's chairs (parts marked `fixed`) keep theirs. Selected, it draws all in the selection blue. The swatches and the refusal of a colour near the selection blue (any shade within 14 of a selection shade) are in the same module.

## Decks

A deck is its slab ([heights-decks.md](heights-decks.md)) extruded with its holes open (`slabPrism`): a solid deck from the floor, a hollow one from its underside, to its top. It draws in mid oak (`STYLE_3D.deck`, top `#c49a6c`), its top in its finish if any ([finishes.md](finishes.md)), all blue when selected. The roof's slab draws only with the Roof switch on ([roofs.md](roofs.md)); the roof's structure draws whenever it is on, the switch on or off ([roof-structure.md](roof-structure.md)).

## look in 3D

`look` with `view: "3d"` ([mcp.md](mcp.md)) takes `yaw`, `tilt`, `layout`, `roof`, `centre`, `zoom`, `lofts`, `shadows`, `roofShadows`, `sunDirection` and `sunHeight`, the panel's view by default; the same values give the panel's camera and lighting. `lookScene3d` (`view3d/look3d.ts`) returns faces, bounds, the view and colours, never pixels, and refuses a tilt outside 17.5 to 90, a centre outside the house, a zoom under 1 or past the stop (naming the closest), a drawing without walls and an unknown layout. It always shows finishes, selects nothing and has no flip. The MCP draws it with `raster3d` at 1100 px square through the panel's uniform. The caption names the layout, the angles, the centre and zoom when set, what the cutaway, Roof or Lofts switch shows, and any surroundings as not part of the drawing.

## Testing

Two renderers draw one picture, shadows and glass included: the panel's WebGL picture of the sample studio agrees with `look`'s PNG on 97 % of pixels within 8 per channel (96.5 % zoomed in). Sections and the PDF draw no sun and no see-through glass; they are unchanged. Frozen pictures stay orthographic. On the samples, every drawn point lies 0.30 m or more before the eye at the stop (`camera-clearance.test.ts`).

## Limits

- The eye stays outside, 17.5° or more down (no undersides drawn); no vertical pan or keyboard zoom.
- The sun is set by angle. There is no solar position by date or time, light from lamps, soft shadow edge or light tinted by glass. Sheer curtains and a shower screen are opaque.
- A face is glass by its colour: a colour typed as exactly the glass colour (`#a9cdea`) turns see-through.
- A face's own line in exactly the edge colour (`#6f6d68`) never shades: the seam pass keeps a wall's outline as such lines, so a joint typed in that colour stays lit in a shadow.
- No selecting or editing in 3D.
- The frame reads only walls and ceilings, never door leaves or the roof's overhang: a wide door leaf swinging outward from a very small room can run off the picture.
- A leaf has one pose ([openings-drawn.md](openings-drawn.md)). No piece's parts read another's.
- No textures, imported models, bevels, lying cylinders or sloped parts.
- No 3D view on the PDF and no WebGPU 3D renderer; `look`'s pictures stay square.
- An L joint whose walls have different tops keeps its mitred corner.
- A wall's own faces are told by colour, not by a mark: a frame or leaf drawn in exactly a wall finish's shade, in the wall's plane, would lose a line it shares with the wall. The joinery colours are fixed, so it takes a finish typed to match one.

## At levels

The 3D view has no viewed level and no cut: changing the viewed level never changes it, and every level draws at once ([levels.md](levels.md)), unless the Lofts switch is off: then every level above the floor is hidden with its decks, guards, walls and pieces, and platforms, which are no level, stay. The camera reads no level: the pivot's plane is at half the framed box's height whatever the levels. Walls never draw thin or dashed in 3D. Rooms' floors draw at 0.00. A platform is a solid slab from the floor to its top, its pieces on its top. A loft is a hollow slab with room under it, its pieces on its top, the walls standing on it from its top (`wallRange`) with their openings, and its guards. The cutaway asks the same question of every wall, a loft's included: a room on one side only. Every level casts and receives the sun's shadows at once: a loft shades the room under its south-east edge, and with the Lofts switch off the hidden levels cast nothing. Claude's `look` in 3D shows the same, for the layout it names.
