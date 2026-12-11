// The roof's stored values (roofs.03, .15), apart from its geometry so the parser and the model can read them with no
// import cycle.

export const ROOF_SHAPES = ["flat", "shed", "gable"] as const;
export type RoofShape = (typeof ROOF_SHAPES)[number];
/** The side the roof falls toward (roofs.15): a shed's low side; for a gable only its axis counts. */
export const FALLS = ["-y", "+y", "-x", "+x"] as const;
export type Falls = (typeof FALLS)[number];
/**
 * A gable's ends (attic.17, .24): a vertical gable or a hip at each end of the ridge, the start being its end at the
 * lower coordinate. Only a gable reads them; a row without them has gables at both ends.
 */
export const ENDS = ["gables", "hipStart", "hipEnd", "hips"] as const;
export type Ends = (typeof ENDS)[number];

// The roof's exposed structure (rafters.02, .03): its values; its defaults, ranges and parser are roof-structure.ts.
/** A member kind's section: its width across, and its depth hanging below the ceiling's plane, in metres. */
export type MemberSize = { w: number; d: number };
export type StructureColour = "wood" | "dark";
/** Flat, as every stored row's fields must be one level deep at most (the wire's rule): each kind's width and depth apart. */
export type RoofStructure = {
  purlins: number; spacing: number; colour: StructureColour;
  rafterWidth: number; rafterDepth: number; purlinWidth: number; purlinDepth: number; ridgeWidth: number; ridgeDepth: number;
};
export type MemberKind = "rafter" | "purlin" | "ridge";
/** The ceiling row's structure field: kept while the ceiling is flat, drawn only under a shed or gable. */
export type StructureField = { structure?: RoofStructure };
