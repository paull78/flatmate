# Roadmap

What Flatmate does not do yet and is meant to: one paragraph per feature, with what it would need from the code. There are no dates. The order of the first list is the intended next order; the groups after it are by area, in no order. A built feature leaves this page for the document of its topic. What Flatmate leaves out on purpose is in [overview.md](overview.md).

## Next, in this order

The attic features are done and walked through together, Claude's tools reviewed, and v0.1.7 released with the seven sample houses.

**Pieces outside the walls.** An outdoor AC unit first (on a pad, or on brackets at an elevation), then gas bottles, a water tank and bins, standing against an outer wall's outside face, shared by every layout like an opening and listed under no room. Out: the line between the indoor and outdoor units, outdoor furniture. The fit rule (I10 in `packages/domain/src/queries/fit.ts`) keeps every piece inside one room or one deck; this group needs one exception to it, with a plain reason when the piece isn't against an outside face. Claude: `place_object` and `move_object` take a piece against a wall's outside face, and `get_drawing` lists it under no room.

**Dropped ceilings.** A lowered ceiling over part of a room, as a rectangle drawn and edited with a deck's gestures, with an underside height and a type: Classic (solid up to the ceiling) or Cove (a band along its edges, full height inside). Inside one room, its underside at least 2.00 m and not below the head of an opening under it. Out: non-rectangular or sloped drops. It needs a new table in the `Document` and `ceilingOver` (`vertical.ts`) returning the lowest underside at a point, so pieces against the ceiling and decks' headroom follow it. Claude: an add and a set tool shaped as `add_deck` and `set_deck`, `delete` for one, and `get_drawing` listing them.

**Furniture from your own outline.** A "Draw to fit" tile takes a straight, L or U footprint and offers two to four proposals of ordinary pieces that all fit, each with a one-line reason; picking one places them in every layout as one changeset. First wardrobes (modules of 45 to 120 cm, a filler panel up to 0.10 m), then kitchens (sink, hob, dishwasher, fridge and counters by a fixed table of rules). Out: islands, wall cabinets, editing a placed run as a whole. It needs pure generator functions in `@fm/editor`, tested by tables and properties, and two Claude tools to ask for proposals and place one. Claude: a reading tool giving an outline's proposals, and one placing a proposal in every layout, all or none.

**Homes on several floors.** A storey is a level that carries rooms: its own walls, outer walls copied up once and never linked, the floor below as a reference, a height and a traced picture per floor, stairs between floors, stacked 3D, a sheet per floor and Claude on any floor. Built whole or not at all. To settle: how many floors, basements and split levels, and roofs over a stepped house. Levels come only from decks (`levels` in `packages/domain/src/queries/levels.ts`), and the ceiling and the underlay are one row each (`CEILING_ID`, `UNDERLAY_ID` in `packages/domain/src/model.ts`); floors need a level that owns walls and rooms, and a ceiling and a picture per floor. Claude: a floor on every tool that draws or places, `get_drawing` and `look` per floor, a tool adding a storey, and the instructions' Levels paragraph rewritten.

**An eye-level 3D view.** Standing in a room, the eye placed on the plan. The eye stays outside today (`camera3d.ts`); inside needs clipping near the eye, bottom faces (`prism`, `slabPrism`), head soffits (`wallFaces`), a ceiling and no cutaway. Claude: `look`'s 3D takes an eye on the plan and a direction.

**A clipping plane in 3D.** Everything above a height cut away, as the plan's cut. Cut solids need caps; sections clip faces already (`view3d/section-cut.ts`). Claude: `look`'s 3D takes the cut's height.

## Furniture and windows

**Blinds on windows.** A roller, Roman or Venetian blind on a window's room side, beside the two dressings that exist (a sheer curtain and a roller-shutter box). It needs a third field on `Opening` (`model.ts`) next to `sheer` and `shutterBox`, read where `dressings` allows them in `packages/domain/src/opening-kinds.ts`. Claude: `add_window` and `set_opening` take the blind, and `get_drawing` lists it beside `sheer` and `shutterBox`.

**Clearances around a stove or fireplace.** A wood stove or fireplace keeps the distance its maker or the local code asks for from walls and pieces that burn, less behind a heat shield: drawn as a zone beside its use zone and warned about the same way. Nothing checks it today; the Tree house's stove stands 0.18 m off the bathroom wall, as a shielded one would. Claude: `get_drawing`'s blocked list names it.

**Window dressings, the rest.** Curtains on doors, a curtain checked against pieces as a use zone, a casement's swing drawn through its sheer, a TV on a swing arm, a picture's image, and gallery walls. Each needs a field or a check on the opening or the hung piece it extends. Claude: `add_door` and `set_opening` take a curtain, and a curtain's zone joins `blocked`.

**Lights, the rest.** An arc floor lamp, a table lamp, a swing-arm wall light, a torchiere, a picture light, and more looks (a globe on a stem, a bowl or schoolhouse pendant, a lantern, a disc wall light, a barn light). An arc lamp reaches over a sofa, so it needs a collision footprint shaped like its base and arc, as an `ell`'s parts are; a table lamp needs "On top of" (Stacking helpers) to stand on a nightstand. More looks would be better carried by a stored look field on the light kinds (`light` in `packages/domain/src/kind-rows.ts`) than by more kinds, as a piece does not store its preset. Claude: `place_object` takes the new kinds; an arc lamp's footprint is its own refusal's words.

**Stacking helpers.** Stacked presets drawn as bands (washer and dryer, fridge and top cabinet), an "On top of" choice that sets the elevation to the top of the piece under it, and a height strip in Properties with every range over the footprint. They need no data change: a query over `rangeOf` for the placements under a footprint. Claude: `place_object` and `set_size` take the piece a new one stands on top of.

**Walk paths.** A check of the way between doors and furniture, beyond today's door swings and use zones, and swept checks for a flip. It needs a path query in `@fm/domain` and a warning kind beside the blocked-zone warnings. Claude: `get_drawing`'s `blocked` lists a blocked path beside the zones, and `look` draws it in amber.

**Sizes, the rest.** A minimum and maximum size per kind, a typed elevation while placing, typing a size on the canvas, and turning a drawn ghost. A size range needs a column on the kind's row in `kind-rows.ts`. Claude: `place_object` and `set_size` refuse a size off the kind's range, naming the range.

**More pieces.** An island, a bunk bed, a shoe cabinet, a sideboard, a column of modules stacked bottom to top, and a finish per piece. A kind is a row in `kinds.ts` or `kinds-more.ts`; a finish per piece needs a field on `LayoutObject`. Claude: `place_object` takes the new kinds, and `set_finish` a piece's finish.

**Quick add, later.** A palette at the cursor, recent pieces, and tools and doors in the same search. It needs the quick-add search to index tools and opening kinds beside the kinds.

## Decks, stairs and structure

**Decks of any shape.** A deck as a polygon (an L-shaped loft, a loft that follows the walls), and round or polygon holes. `Deck` and `DeckHole` (`model.ts`) are rectangles; the deck rules, levels, landing rule, slab and exports move to polygons, with holes as inner rings as rooms have. Claude: `add_deck`, `set_deck`, `add_hole` and `set_hole` take an outline beside the rectangle, and `get_drawing` lists it.

**Walls under a deck, rooms on a loft.** A floor wall whose top follows a deck's underside, and rooms, tags and areas for walls standing on a loft. It needs a wall top that reads the deck over it, and room finding per level. Claude: `set_wall_top` takes a deck's underside, and `label_room` and `add_area` take `on` with a loft's id.

**Columns and hangers.** Round columns, a column at a wall's end or corner with the wall ending on it, and hangers from the ceiling holding a deck. A column is a wall row with `column` set (`packages/domain/src/column-checks.ts`), so a round one needs a shape of its own. Claude: `add_column` and `set_column` take a round shape and a wall's end, and `set_deck` its hangers.

**More stairs.** U stairs with a half landing, floating treads, a pull-down loft ladder, a library ladder, a mirrored spiral, a winder with a straight run before its turn, and an L of winders; a setter for a stair's start deck (Properties shows "Starts at" read only); a headroom rule for loft stairs under a low roof; a rail on part of a deck's side and a stair's rail height. A kind is a row with a `stair` rule in `kinds.ts`. Claude: `place_object` takes the new stair kinds, `set_stair` the start deck and the rail's height, and `set_deck` a rail on part of a side.

**Stair from below, the rest.** A real hole with the storey below, an L or spiral arriving from below, a guard kind per side and a handrail down the flight; and on a loft under a low ceiling, the floor-only reason before the height refusal. A stair from below is a piece over the floor (`docs/specs/stair-below.md`); a hole needs a floor below it and fit checking floor-only first. Claude: `set_stair_below` takes a guard kind per side and a handrail.

**Beams, the rest.** A beam on a loft past its edge, and a check that a beam rests on something. They need a support check in the fit rule.

**Trailer, the rest.** A gooseneck trailer with the house's end raised over the neck, a porch, and a loft cantilevered past an end wall. They need walls on a raised floor and a deck outside the walls. Claude: `set_project_field`'s trailer takes a gooseneck, and `add_deck` a deck past the walls.

## Heights, roofs, openings and finishes

**Pieces fitted against the roof's members.** A piece refused where it would meet a rafter, purlin, ridge beam or hip rafter, as it is refused above the ceiling. Today only a hung piece's drop stops under them (`membersOver`, [furniture.md](furniture.md#placing-a-piece)); a piece placed at its default, moved, shortened, given an elevation in Properties, or met by a roof edit (pitch, spacing, eave) can still run into one. What remains: `membersOver` read by the ghost's search, the lowering, moves and Claude's `place_object` and `move_object`, refusing with the member named ("into a rafter", as one names the ceiling), and a ceiling-hung piece landing between two rafters. Recommended, the middle route: refuse a member for new placements and moves only, keep it out of the whole drawing's check (`validateDocument`), so a drawing with a piece already in a member stays valid and editable, and a roof edit that brings a member into a piece is shown, not refused. A full refusal would make every edit of such a drawing fail until the piece moves (PHILOSOPHY 1 and 4 against old drawings); a warning alone would let the ghost place into a member (against "the ghost is the click"). Claude: the refusal names the member, as one names the ceiling.

**The roof terrace.** A roof terrace cuts one slope down to an open floor, with a wall at the back, the slope's cheeks at the sides and a parapet at the eave. Out: a terrace on a flat roof. Weighed after dormers, which are now in, as the balcony roof window already gives most attics their way out ([roof-windows.md](roof-windows.md)). The ceiling row (`CEILING_ID`) holds one roof, flat, shed or a gable that may be hipped, cut by roof windows and raised by dormers ([dormers.md](dormers.md)); a terrace cuts the roof down to a floor with walls of its own. Claude: an add and a set tool shaped as `add_dormer` and `set_dormer`, and `get_drawing` listing it under `roof`.

**Gable dormers.** A dormer whose own roof is a small gable, its ridge running up the slope to meet the main roof in two valleys, beside today's shed dormer ([dormers.md](dormers.md)). The ceiling under a dormer is one plane today (`dormerViews` in `packages/domain/src/queries/dormers.ts`); a gable dormer has two, so its piece of the headroom region, its cheeks in 3D and its band in sections each split in two. Hipped and eyebrow dormers stay out. Claude: `add_dormer` and `set_dormer` take the dormer's roof, shed or gable.

**A dormer set back from the eave.** A dormer whose front stands up from the slope, some way up from the eave, on a short wall of its own, instead of rising flush from the eave wall. Its front is a new wall-like row standing on the roof, not on the floor, so its windows, fit and 3D need a wall that is not on the floor; today a dormer's front is always the eave wall raised ([dormers.md](dormers.md#the-row)). Claude: `add_dormer` and `set_dormer` take the front's distance up the slope.

**Roof shapes, the rest.** Valleys, a half-hip, a hipped end with its own pitch, an L-shaped house's own roofs, an overhang per side, the pitch in percent or x:12, and a roof plan on sheets. `ROOF_SHAPES` (`packages/domain/src/roof-shapes.ts`) holds flat, shed and gable, and `ENDS` a vertical gable or a hip at each end of a gable's ridge, every slope at the roof's one `pitch`; a roof has one `overhang`. Claude: `set_ceiling` takes a half-hip, an end's own pitch and an overhang per side.

**Headroom per use, the rest.** A Murphy bed and a sofa bed, a loft's underside, a beam or a piece over a bed as blockers, and a height of one's own. The roof blocks use zones and a bed's sit-up room today, the roof alone counting ([headroom.md](headroom.md#headroom-per-use)); the other beds need a mattress height per kind (`SIT_UP_KINDS` in `packages/domain/src/queries/zone-headroom.ts`).

**Openings, the rest.** A door open or closed in 3D (a stored value per door), a balcony roof window closed (it is always drawn open), its sashes in sections (drawn closed there), its clear zone on a loft (floor only today), a door's own sill, a bifold door, awning, sliding-sash and double-hung windows, arched and round windows, and a garage door. An `Opening` stores no open state, and a kind is a row of `OPENING_KINDS`. Claude: `add_door`, `add_window` and `set_opening` take the new kinds, a door's sill and its open state, and `set_roof_window` a closed one.

**Finishes, the rest.** The ceiling's finish, a splashback (a band not from the floor), stone and slate, a finish per named area, finishes on columns and on a deck's underside, photo textures, and the colour picker elsewhere with recent colours and an eyedropper. A motif is an entry of `MOTIF_IDS` (`packages/domain/src/finishes.ts`); an area's finish needs a field on `Area` (`packages/domain/src/area.ts`). Claude: `set_finish` takes the ceiling, a splashback, a named area, a column and a deck's underside.

## Plan drawing and editing

**Wall editing, the rest.** A box selection that also takes decks, columns and named areas, a wall-hung piece that follows its wall when the wall moves, typing a wall's clear distance to its neighbour, drawing a wall by its face with Tab to pick the side, arrow nudges for walls (`packages/editor/src/tools/nudge.ts` nudges pieces, columns, decks and holes), and Split's typed distance from the nearer end. Each extends the tools in `packages/editor/src/tools/`.

**Framing what's drawn.** Opening a drawing frames its walls' joints with a 48 px margin, so a roof's overhang and the section marks can sit a few pixels from the canvas's edge. Framing the whole drawn extent needs a box from the scene (`packages/editor/src/camera.ts`'s `frameBox` fed by the scene's bounds), not from the joints.

**Interior wall crossings.** A wall drawn across another splits both, with deterministic ids. Walls may only meet at joints today, so it touches ids, dependencies and label merges. Claude: `add_wall` and `add_walls` split the walls they cross, and the reply's `walls` lists every piece.

**Click cycling.** Repeated clicks on one spot step through everything under the pointer, in the right-click list's order, replacing the special cycles for stacks, holes, stacked openings and areas. It needs the hit list to keep the last click's place.

**Label placement.** Stair labels and room tags that avoid each other, walls and pieces. It needs one placement pass over every label of the plan, in place of each label placed alone. Cases seen: the "1.50" and "2.00" headroom labels on a door's swing (they keep off room tags already); a slope's arrow and its pitch text on a piece or by a door's swing (they keep off roof windows and dormers already); a roof line's name ("Ridge") on a piece; and in `look`'s plan picture a ridge or hip line through a room's tag, which the web app backs with white.

**The e2e suite under load.** With the default worker count and another session's load the suite slowed from 6 to 28 minutes and lost tests to timeouts that pass alone; with three workers it passed whole. Pick the worker count from the machine's free cores, or split the heaviest specs further, so a full run is green whenever the code is.

**Named areas, the rest.** A tint per area while the Zone tool is out, turned areas, and areas on a loft. `Area` is an unturned rectangle. Claude: `add_area` and `set_area` take a rotation and `on` with a loft's id.

**Faster drawing.** A room from typed dimensions or a template, a loop mode for walls, free text labels, a measure tool, a grid toggle, align and distribute, and feet and ft² on screen. Each is a tool or a command in `@fm/editor` over the existing wall and room commands. Claude: a tool for a free text label; the rest are gestures Claude's typed coordinates already cover.

**A PDF page as the underlay.** The import takes PNG, JPEG, WebP and GIF and stores a JPEG (`packages/web/src/adapters/underlay-import.ts`).

## 3D view

**Better-looking parts.** More parts per kind, tapered cylinders and rounded boxes, the toilet first, each judged against a reference picture. It needs new part shapes in `packages/editor/src/view3d/parts/`.

**More in 3D.** Textures and skies, selecting in 3D, parts that move along a path in a flip (`flipPoses` moves boxes only), palette themes per viewer, and AI renderings from the 3D view (research first).

**More light and glass.** Sheer curtains and a glass shower screen see-through, soft shadow edges, a sun by the time of day or the house's orientation, and lamps that light. Today one sun set by angle casts hard shadows from a 2048² map and glass is one tint ([view3d.md](view3d.md)); sheers need a second opacity, soft edges a filtered lookup, lamps a light per piece.

**A very large drawing's first 3D frame.** On the 50 × 50 test grid (5,100 walls, 2,500 rooms, seeded under `FM_PERF`) the 3D panel's first frame takes 25 to 29 s, against 44 ms when the perf spec last recorded it, and on main the page stops answering until a click times out. Later frames are fast (median 0.1 ms), so the cost is in building the scene, not drawing it. It needs the first frame profiled (`sceneFaces`, `wallSeams`, `triangles3d` and the cutaway on the grid) and a budget for it in the perf spec, which records but never asserts today. Real homes are far smaller, so it waits its turn.

**One clip for walls under the roof.** A wall's top is cut under the ceiling by two paths in 3D, `ceiling-clip.ts` for the roof's planes and `raised-clip.ts` with a dormer's plane over its rectangle, and a section draws its own line of the same ceiling (`section-roof.ts`). One clip that takes the planes and the raised rectangles would serve both views, so a new roof shape (a gable dormer, a roof terrace) is cut once.

## Exports

**Schedules.** Room numbers in tags and the rooms table, and a door and window schedule with opening tags on the plan. They need a number per room and per opening, and a table beside the rooms table. Claude: `get_drawing` lists room and opening numbers, and `add_sheet` takes a schedule.

**The 3D view on the PDF.** A sheet kind for it beside `SHEET_KINDS` (`model.ts`). Claude: `add_sheet` and `set_sheet` take the 3D kind with `look`'s angles.

**Later.** Automatic dimension chains, site context (trees, cars, outdoor furniture), and DXF export. DXF needs a writer in `@fm/export`; site context needs pieces outside the rooms.

## Files and collaboration

**Local-folder workspace.** A workspace over a local folder through the File System Access API (Chromium only): it lists `*.flatmate.json` files, creates, opens and saves them whole, never talks to the server; one tab per file, the last save wins. It needs a folder adapter for the workspace port in `@fm/web`, with every file opened as a `LocalDocument` (`packages/editor/src/document/local-document.ts`).

**Saving to a file in server mode.** Local mode already saves a drawing as a downloaded `<name>.flatmate.json` and opens one (collaboration). What's left is server mode and a written file rather than a download: autosave, Cmd+S, and Cancel or Discard when leaving with unsaved work. `saveSnapshot` (`packages/editor/src/ports/effects.ts`) is declared and never emitted, and `saveResult` (`ports/events.ts`) is ignored; it needs the editor to emit the one and handle the other, and a shell adapter that writes the file.

**Offline editing.** Edits without a server need a queue and a rebase policy; a shared document allows one edit waiting for the server.

**Sharing.** Share links, version history, and a read-only phone viewer. They need accounts or link tokens in the server.

**Claude in the demo's tab (WebMCP).** The demo at flatmate.ottana.net/try offers Claude's tools from the page itself, through WebMCP (`navigator.modelContext.registerTool()`), so an agent in the visitor's browser edits the tab's drawing as Claude edits a project over MCP, with no install and no server. It waits for a client: WebMCP is an early preview behind a flag in Chrome, and Claude in Chrome doesn't call a page's tools yet. The tool groups in `packages/mcp/src/` reach the editor only through the kit in `tool-kit.ts`, built on one `EditorSession` (`session.ts`), which is Node-bound (`node:async_hooks`) and talks to the server over WebSocket; it needs a session over the page's own store in local mode, the tools registered from the demo build only, and `look`'s pictures drawn in the page (`rasterise.ts` uses the native `@resvg/resvg-js`).
## Graphics and a native shell

**Renderer leftovers.** Input coalescing, reusing the WebGL 2D buffers, a WebGPU 3D renderer, GLSL generated from WGSL, and an exact angle comparator in place of `atan2` in `packages/domain/src/queries/outlines.ts`. The web app's main chunk is 927 kB, over Vite's 500 kB warning; splitting it (the 3D panel, the sheets view and the exporters loaded when first opened) would bring it back under.

**A desktop app.** Set aside while the demo at flatmate.ottana.net/try covers trying Flatmate with nothing to install, and until signing is worth paying for. Flatmate installed like any app on macOS, Windows and Linux, with no clone and no `pnpm`: a Tauri 2 window on the system's webview (WebKit, WebView2, WebKitGTK) showing today's web app unchanged, served by Tauri itself, with the server and Claude's MCP in one executable compiled by Bun beside it. The Rust host keeps one instance (a second launch focuses the open window), starts the server on port 8787 with its data in the system's app data folder, restarts it after a crash (the loop in `scripts/start.sh` moves into the host), waits for it to listen, opens the window, and stops it on quit; a first launch seeds the sample houses. Claude's configuration points at the executable's `mcp` subcommand, so Claude needs nothing installed. Installers (dmg, msi, AppImage) are built on each system by GitHub Actions and attached to the public repo's releases, and the site gets a downloads section that the demo's Get Flatmate link points to. Out: auto-update, file associations, custom menus, collaboration across machines, phones. A spike comes first, with a go or no-go and the download size measured: whether `ws`, the JSON files and seeding work from a Bun executable, whether the `@resvg/resvg-js` native addon in `packages/mcp` survives compilation (else `@resvg/resvg-wasm`), and whether the renderer ladder (`packages/web/src/renderer-switch.ts`) draws in each webview, WebKitGTK the likeliest to fall back. It also needs the Origin check (`packages/server/src/adapters/ws-transport.ts`) to accept the Windows webview's `http://tauri.localhost`; downloads of PNG, SVG and PDF, which use `<a download>` today, through a save dialog; underlay drops left to the page; and outside links opened in the system browser. Releases need signing: an Apple Developer ID with notarization on macOS, or users open the app by right-click (Homebrew's main cask list takes only apps that pass Gatekeeper; a tap of our own could carry an unsigned one meanwhile); Windows signing, or a note about the SmartScreen warning while the versions are 0.x; none on Linux. Trying the Windows and Linux installers needs a machine or a virtual machine for each.

**A native shell.** One Rust and wgpu shell for macOS, Windows and Linux, running the TypeScript core in an embedded JS engine and talking to the unchanged server over WebSocket; after the features settle. Canvas2D stays the web default.
