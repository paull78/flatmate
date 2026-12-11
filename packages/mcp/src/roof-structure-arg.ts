import { STRUCTURE_DEFAULTS, roofStructure, type Command, type Document, type RoofStructure } from "@fm/domain";

// set_ceiling's structure (rafters.06): false clears it; an object changes the values it names over the roof's own
// structure, or the defaults on a roof without one. Its fields are the stored row's, as get_drawing lists them.

export type StructureArg = false | { [K in keyof RoofStructure]?: RoofStructure[K] | undefined };

/** The setRoofStructure command a structure argument asks for, on `doc` as it is. */
export function structureCommand(doc: Document, arg: StructureArg): Command {
  if (arg === false) return { type: "setRoofStructure", structure: null };
  const was = roofStructure(doc) ?? STRUCTURE_DEFAULTS;
  const given = Object.fromEntries(Object.entries(arg).filter(([, v]) => v !== undefined));
  return { type: "setRoofStructure", structure: { ...was, ...given } };
}
