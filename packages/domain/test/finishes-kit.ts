import { motifDefaults } from "../src/finishes";
import type { Document, Wall, WallSides } from "../src/model";
import { sidesOf } from "../src/wall-sides";
import { docOf } from "./helpers";

// Finishes for the wall and room finish tests: three plain colours, two rooms sharing a wall, a wall's sides.

export const white = { ...motifDefaults("plain"), colour: "#f2f0eb" };

export const navy = { ...motifDefaults("plain"), colour: "#2f3e57" };

export const sage = { ...motifDefaults("plain"), colour: "#a8b59a" };

export function twoRooms(): Document {
  return docOf({
    joints: [["A", 0, 0], ["B", 2, 0], ["C", 6, 0], ["D", 6, 3], ["E", 2, 3], ["F", 0, 3]],
    walls: [["AB", "A", "B"], ["BC", "B", "C"], ["CD", "C", "D"], ["DE", "D", "E"], ["EF", "E", "F"], ["FA", "F", "A"], ["BE", "B", "E"]],
    labels: [["Bath", 1, 1.5, "Bath"], ["Main", 4, 1.5, "Main"]],
  });
}

export const wallSidesOf = (w: Wall | undefined): WallSides | undefined => (w ? sidesOf(w) : undefined);
