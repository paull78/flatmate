import type { RoofStructure, GuardValue, PlanSide, Finish, SideFinish, OpeningKind, Side, ObjectOption } from "@fm/domain";
import type { Point } from "@fm/protocol";
import type { SectionLine } from "./section-lines";
import type { SheetLine } from "./sheet-lines";
import type { StairLine } from "./stair-lines";

// The listing's shapes (drawing.ts builds them).

export type XY = [number, number];
export type ProjectSummary = { id: string; name: string; status: string };
export type Region = { min: Point; max: Point };
export type DrawingCounts = {
  walls: number; joints: number; rooms: number; labels: number; unplacedLabels: number; objects: number; openings: number; dimensions: number; decks: number;
  columns: number;
};
/** A column: its centre, width along its rotation, depth, rotation in degrees, range in metres and its line's walls. */
export type ColumnSummary = {
  id: string; centre: XY; width: number; depth: number; rotation: number; range: { bottom: number; top: number }; inLineOf: string[] | null;
  /** The deck it stands on; left out on the floor. */
  on?: string;
  /** The deck it reaches up to; left out for the ceiling or a height. */
  top?: string;
};
export type StateSummary = { id: string; name: string };
/** A blocked clearance: "Wardrobe (o2) front zone" or "Door d0 swing", by "Bed (o3)" or "wall". */
export type Blocked = { zone: string; by: string };
export type LayoutSummary = StateSummary & { blocked: Blocked[] };
/** A side's use zone: its depth and its insets from the side's corners, in metres. */
type ZoneSummary = { depth: number; start: number; end: number };
/**
 * `sides` are the sides with a use zone, in the order front, back, left, right; listed in any configuration. `zones`
 * has one key per side in `sides`: its zone (stored or the kind's default, clamped to the side), or null where the
 * configuration has no zone.
 */
export type PlacementSummary = { centre: XY; rotation: number; config: string; on: string; sides: Side[]; zones: Partial<Record<Side, ZoneSummary | null>> };
/**
 * A deck: its centre, size before rotation, the four corners, its top, solid flag and range in metres above the floor;
 * its holes (stairwell.10), each with its centre, size along the deck's axes and corners; the slab's area (the deck's
 * less its holes', the domain's).
 */
export type DeckSummary = {
  id: string; name: string; centre: XY; width: number; depth: number; rotation: number; corners: XY[]; top: number; solid: boolean; guards: Record<PlanSide, GuardValue>;
  range: { bottom: number; top: number }; holes: HoleSummary[]; slabArea: number; finish: Finish | null;
};
type HoleSummary = { id: string; centre: XY; width: number; depth: number; corners: XY[]; guard: GuardValue };
export type ObjectSummary = {
  id: string;
  kind: string;
  name: string;
  sizes: Record<string, { width: number; depth: number; height: number; elevation: number | "ceiling" }>;
  /** Its place when it is the same in every layout; else `placements`, per layout, null where it is absent. */
  placement?: PlacementSummary;
  placements?: Record<string, PlacementSummary | null>;
  stair?: StairLine; // stairs only: what it reaches, its risers, going and run, and its warnings
  colour?: string; // its colour, #rrggbb, absent for the kind's default (colours.09)
  swatch?: string; // the colour's swatch name in its material, absent for a custom colour
  options?: ObjectOption[]; // the options that are on, in OBJECT_OPTIONS order (library.10); absent when none
  guard?: { kind: "railing" | "glass"; height: number }; // a stair from below's guard (atticstair.08); absent for other kinds
  sides?: { left: boolean; right: boolean; end: boolean }; // and which of its sides have it
  arms?: { back: number; left: number }; // an `L` piece's arm depths (catalog.17), shared by every layout; absent for other kinds
  linked?: false; // an exception, placed per layout, with two or more layouts (review.07); absent when the same in every layout
};
/** A door lists its leaf (side, hinge, glazing); a window only where it is (the kind's `door` row, domain kinds.ts). */
/**
 * An opening: its kind and the kind's name, and only the side, hinge and glazing its kind uses (openkinds.12); a
 * window's sill and every opening's own height above it, a door's from its wall's bottom (sills.08).
 */
export type OpeningSummary = { id: string; kind: OpeningKind; name: string; offset: number; width: number; side?: "left" | "right"; hinge?: "a" | "b"; glazed?: boolean; sill?: number; height: number | "ceiling"; top?: { lowest: number; highest: number }; sheer?: "glass" | "floor"; shutterBox?: true };
/** A level: the floor (height 0, no decks) or a deck top at or above the floor's cut, with its decks and its cut. */
export type LevelSummary = { height: number; name: string; decks: string[]; cut: number };
export type UnderlaySummary = { bounds: { min: XY; max: XY }; metresPerPixel: number; scaled: boolean };
export type DimensionSummary = { id: string; from: XY; to: XY; offset: number; length: number };
// A wall's top is a height above what it stands on, as set_wall_top takes it (pillars.50 c); `on` is its deck, left
// out for the floor, so floor walls read as before.
/** A custom wall side's finish and band as listed, only the custom sides (surfaces step 14, inherit.01). */
export type SidesSummary = Partial<Record<"left" | "right", SideFinish>>;
// `angle`: degrees off the nearest axis, only for a wall up to a degree off (straight.11): an invisible slant, listed.
export type WallSummary = { id: string; a: string; b: string; from: XY; to: XY; length: number; thickness?: number; on?: string; top?: number; angle?: number; openings?: OpeningSummary[]; sides?: SidesSummary };
/** A room label, its floor finish (null without one, finishes.14) and its walls default when it has one (inherit.01). */
export type LabelSummary = { id: string; name: string; finish: Finish | null; walls?: SideFinish };
/** A named area (areas.13): its rectangle, and its area, the rectangle cut to its room's clear floor (null when unknown). */
export type AreaSummary = { id: string; name: string; centre: XY; width: number; depth: number; area: number | null };
export type RoomSummary = {
  labels: LabelSummary[];
  areas?: AreaSummary[];
  area: number | null;
  areaAbove150?: number;
  note?: string;
  outline: XY[];
  floor?: XY[];
  holes?: { outline: XY[]; floor?: XY[] }[];
  freeFloor?: Record<string, number | null>;
};
export type RoofWindowSummary = { id: string; centre: XY; width: number; length: number; slope: "lower" | "upper" | "left" | "right"; type?: "balcony" };
export type EndsWord = "none" | "both" | "lower" | "upper" | "left" | "right";
/** A dormer (dormers.13): its slope, its front's ends along that eave, the front's top, its pitch and its depth on the plan. */
export type DormerSummary = { id: string; slope: "lower" | "upper" | "left" | "right"; from: number; to: number; height: number; pitch: number; depth: number };
export type RoofSummary = { shape: "shed" | "gable"; falls: "lower" | "upper" | "left" | "right"; ends?: EndsWord; lowSide: number; pitch: number; highSide: number; overhang: number; covering?: Finish; structure?: RoofStructure; windows?: RoofWindowSummary[]; dormers?: DormerSummary[] };

export type DrawingSummary = {
  project: ProjectSummary;
  units: "m";
  counts: DrawingCounts;
  layouts: LayoutSummary[];
  walls: WallSummary[];
  joints: { id: string; at: XY }[];
  rooms: RoomSummary[];
  unplacedLabels: (LabelSummary & { at: XY })[];
  unplacedAreas?: AreaSummary[]; // named areas whose centre a wall move left outside every room (areas.04)
  objects: ObjectSummary[];
  decks: DeckSummary[];
  columns?: ColumnSummary[];
  dimensions?: DimensionSummary[];
  fields: Record<string, string>; // the title block's set fields by key (sheet.06)
  underlay: UnderlaySummary | null;
  ceiling: number; // metres (heights.11): the flat ceiling, or a roof's low side
  roof?: RoofSummary; // a shed or gable (roofs.14); none when flat
  outside?: SideFinish; // the house's outside walls default (inherit.07); none when unset
  cut: number; // the plan's cut height in metres (heights.15)
  levels: LevelSummary[];
  sheets: SheetLine[];
  sheetsAutomatic?: true; // no first edit yet: the ids go by place
  sections?: SectionLine[];
};
export type DrawingOverview = {
  project: ProjectSummary;
  units: "m";
  counts: DrawingCounts;
  layouts: StateSummary[];
  bounds: { min: XY; max: XY } | null;
  fields: Record<string, string>;
  underlay: UnderlaySummary | null;
  ceiling: number;
  cut: number;
  levels: LevelSummary[];
  sheets: SheetLine[];
  sheetsAutomatic?: true;
  sections?: SectionLine[];
  hint: string;
};
