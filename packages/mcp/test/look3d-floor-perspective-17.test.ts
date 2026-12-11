import { describe, it } from "vitest";
import { DRAWN } from "./look3d-kit";
import { floorSameWithGround } from "./look3d-heavy";

const STOPS = ["zoom 1", "inner stop"] as const;

// Look's 3D picture with each surroundings: the ground's faces change no floor pixel in perspective, at tilt 17.5
// (one file per tilt, so the four run side by side; with 17, 35, 60 and 90).

describe("look in 3D with surroundings (surroundings.03, .13, .14)", () => {
  it.each(DRAWN.flatMap((value) => STOPS.map((stop) => [value, stop] as const)))("%s: in perspective, a floor's pixels at tilt 17.5, at %s, are the same with the ground's faces and without them", (value, stop) => {
    floorSameWithGround(value, 17.5, stop);
  }, 60_000);
});
