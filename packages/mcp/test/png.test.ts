import { describe, expect, it } from "vitest";
import { encodePng } from "../src/png";
import { decodePng } from "./png-decode";
import { pngPixels } from "./pictures";

// The PNG encoder look's 3D picture goes through (real3d.11, AC-15), read back by png-decode.ts's own decoder.

describe("encodePng", () => {
  const W = 37;
  const H = 23;
  const rgba = new Uint8Array(W * H * 4).map((_, i) => (i % 4 === 3 ? 255 : (i * 7) % 256));

  it("round-trips exactly, every CRC right, as 8-bit RGBA", () => {
    const back = decodePng(encodePng(W, H, rgba));
    expect([back.width, back.height]).toEqual([W, H]);
    expect([...back.pixels]).toEqual([...rgba]);
  });

  it("ends with the standard IEND chunk and decodes through resvg too", () => {
    const png = encodePng(W, H, rgba);
    expect([...png.subarray(png.length - 12)]).toEqual([0, 0, 0, 0, 73, 69, 78, 68, 0xae, 0x42, 0x60, 0x82]);
    expect([...pngPixels(png).pixels]).toEqual([...rgba]);
  });
});
