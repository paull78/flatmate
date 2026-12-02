# Fireplaces and flues

A masonry fireplace, and the way smoke leaves a fireplace or a wood stove: the stove's pipe and the fireplace's stack, drawn up through the ceiling, any loft and beam, and the roof. Both pieces are fitted like any piece ([furniture.md](furniture.md)); what rises above them is drawn only and refuses nothing.

## The Fireplace

A kind, `fireplace` (`IfcSpaceHeater USERDEFINED`), with a front. Its footprint is the masonry breast and the hearth in front of it, the hearth being the front 4/9 of its depth; its height is the mantel's top. It stands on the floor, a platform or, when asked, a loft, and is fitted by its whole footprint and height, so nothing stands on its hearth.

| Preset | Width × depth | Height |
|---|---|---|
| Fireplace (the default) | 1.50 × 0.90 | 1.20 |
| Small | 1.20 × 0.80 | 1.10 |
| Wide | 1.80 × 0.90 | 1.30 |

## Smoke ways

A kind's `flue` column names its smoke way: `"pipe"` for the wood stove, `"stack"` for the fireplace, null for every other kind. Where it stands in its piece is one function, `smokeWayShape` (`packages/domain/src/queries/smoke.ts`), read by the plan and the 3D parts: the stove's pipe, a circle at most 0.15 m across toward the back of its stove; the fireplace's stack, 0.60 × 0.45 m at the back of its breast.

A smoke way rises from its piece's top. Where it ends depends on whether the view draws the roof:

- **No roof drawn** (the 3D view's Roof switch off, the default): at the ceiling or roof over its centre, through any loft and beam (`stemTopOver`, [view3d.md](view3d.md)).
- **The roof drawn** (the Roof switch on, Outside under a flat ceiling; `look` with `roof`; sections): at `chimneyTop`, the roof's top over the piece's centre (the ceiling there plus `ROOF_THICKNESS`, 0.15 m) plus `CHIMNEY_ABOVE_ROOF`, 0.90 m, through any loft and beam. The pipe ends in a round rain cap, two pipe widths across; the stack in a dark stone cap a little wider than it.

The domain owns both ends; the view's switch picks one.

## Through a loft

A smoke way whose piece stands below a loft, its centre under the loft's slab, passes through it in 3D, with the roof drawn or not, and on the plan (`smokeWaysAt`). On the loft's plan it draws as its outline, solid, as anything crossing the cut: the pipe's circle, the stack's rectangle. Nothing refuses a piece on the loft where it passes, nor a loft or beam over a stove or fireplace.

## In 3D

The Fireplace: a dark slate hearth slab, a grey-white masonry breast with a dark firebox opening, 0.45 of its width, and a fire in it (the electric fireplace's flame tongues), and a wood mantel shelf on top over the hearth's back. Above its top, the grey-white stack to where it ends. The stove draws as before, its pipe dark.

## On the plan

The Fireplace: its outline, the line across where the hearth meets the breast, and the firebox's opening into the breast. Its palette card shows the same symbol. The stove's symbol is unchanged.

## The palette

The Fireplace sits in the Basic group right after the wood stove. Quick add finds it by fireplace, hearth, mantel, chimney, open fire and log fire.

## Claude

Claude places a Fireplace with `place_object` (kind `fireplace`, a preset). `place_object`'s description says a stove's flue and a fireplace's chimney are drawn from its top up through any loft, beam and the roof, and refuse nothing; `look` with `roof` draws them above the roof.

## At levels

- **The pieces** stand and are fitted at their surface like any piece.
- **A smoke way** rises from its piece's top on any surface. Passing a loft over it, it draws on that loft's plan, not on the floor's; a piece standing on a loft rises from the loft and draws on no level's plan.
- **Where it ends**, whatever is between: the ceiling or roof over it with no roof drawn, above the roof with the roof drawn.
