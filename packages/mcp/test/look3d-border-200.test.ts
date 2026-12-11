import { describe, it } from "vitest";
import { DRAWN } from "./look3d-kit";
import { borderOnBackground } from "./look3d-heavy";

// Look's 3D picture with each surroundings from yaw 200 (a corner of the studio's box, its diagonal at 200.6°, faces the camera): the square's border stays the background (one file per
// yaw, so the three run side by side; with 200, 225 and 300).

describe("look in 3D with surroundings (surroundings.03, .13, .14)", () => {
  it.each(DRAWN.flatMap((value) => [17.5, 35, 70, 90].map((tilt) => [value, tilt] as const)))("%s: look's PNG from yaw 200 at tilt %s: no pixel on the square's border differs from the background, within the reply budget (AC-02)", (value, tilt) => {
    borderOnBackground(value, 200, tilt);
  }, 30_000);
});
