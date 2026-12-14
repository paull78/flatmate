# Changelog

What changed in each published version, newest first. The versions are 0.x, so the stored format and Claude's tools may still change between them; the changes that break something come first.

## v0.1.8 · 2026-12-14

- Sunlight casts shadows across rooms, furniture, and the ground. Walls hidden by the cutaway still cast shadows, so the light stays steady as you orbit.
- Glass is see-through in windows, glazed doors, roof windows, and glass guards and handrails.
- Both changes appear in the 3D panel, on project cards, and in Claude's 3D `look`.
- Open Lighting in the 3D panel to turn shadows on or off and drag the sun direction and height. The roof can cast shadows while it is hidden. Claude's 3D `look` accepts the same settings.

## v0.1.7 · 2026-12-11

### Claude's tools renamed

Claude's tools were reviewed as one set, and some were renamed. A client that called them by the old names needs the new ones: every tool's input is now strict, so an old or misspelt argument is refused by name instead of ignored.

- `set_options { object, opensInto?, computer?, roundChairs? }` replaces `set_desk`, `set_chairs` and `set_opens_into`. There are 58 tools.
- `set_roof_window` takes the roof window as `roofWindow` (was `window`).
- `copy_layout` takes the layout to copy as `layout` (was `from`).
- `add_stair` takes the deck it goes up to as `reaches` (was `deck`), the word `place_object` and `move_object` use.
- `add_layout`, `copy_layout` and `place_object` reply with the layout's bare id (was `{ id, name }`), like every other reply.

New tools: `add_dormer` and `set_dormer`, `set_colour`, `set_stair_below`. Also new: `add_roof_window` and `set_roof_window` take a `kind` (plain or balcony), `set_ceiling` takes the roof's `structure`, `place_object` takes a `colour`, and a window to the ceiling is `height: "ceiling"`. `draw_room`, `add_wall`, `add_walls` and `split_wall` reply with the new walls' ids, a missing id is refused as "No wall has the id w9", and the plan `look` draws blocked use zones and door swings in amber.

### Attics and roofs

- Roofs down to the floor: eaves from 0 to 10 m, and an A-frame preset at 60°.
- Gables hipped at either end or both.
- Shed dormers on a shed or gable roof, with their front windows, placed from the Opening tool.
- The balcony roof window: its sashes open into a balcony, with a clear zone on the floor in front of it.
- The roof's structure on show: rafters, purlins, a ridge beam and hip rafters, in 3D and in sections.
- A fixed window can follow the ceiling, up to a sloped top, and a gable end can be glazed whole.
- A stair from below: the stair that reaches an attic from the storey under it.
- The 1.50 m and 2.00 m headroom lines on the plan, on paper and in Claude's `look`, and a room's area above 1.50 m in Properties and the rooms table.
- Headroom per use: a warning where the roof blocks the room you stand in (2.00 m) or sit in (1.50 m), and where a bed has no room to sit up.

### Furniture

- A colour for each piece of furniture, storage or appliance, from named swatches or your own, on its main material.
- A wall light or shelf too high for a low slope is placed lower so it fits: it keeps its height and hangs at the highest elevation that fits, under the roof and its rafters and beams. A shelf that fits by getting shorter is shortened, as before.
- A roof window or dormer under a piece can be selected by clicking again on the same spot.

### Sample houses

- Two new sample houses, seven in all: the Attic home, a one-storey house under a gable with three dormers, three roof windows and a stair from below, and the Tree house, a tiny A-frame cabin with a sleeping loft, a wood stove and its rafters on show, entered by a stair from below.

### Fixes

- A refusal names the real reason, and a door whose swing the roof blocks is warned like any blocked swing.
- Room tags and slope arrows keep clear of other labels.
- Touching dormers draw correctly in 3D whichever came first.
- In Properties, the Elevation box of a piece on a loft or platform was squeezed to nothing by its unit ("m above Sleeping loft"); the value now shows and can be edited.

## v0.1.6 · 2026-12-02

- The 3D view in perspective: zoom at the cursor, pan, and a Lofts switch to see under lofts.
- Lights and fans hang from beams and collar ties, not only from the ceiling.
- Fireplaces and wood stoves with their chimneys and flues.

## v0.1.5 · 2026-12-01

Lights and fans, roof windows, the sample houses lit, and the version on the demo.

## v0.1.4 · 2026-11-28

The demo in the browser, and saving and opening a drawing file.

## v0.1.3 · 2026-11-17

Thirteen bug fixes.

## v0.1.2 · 2026-11-16

The website at its own address.

## v0.1.1 · 2026-11-16

The website's address in the README.

## v0.1.0 · 2026-11-16

First public release.
