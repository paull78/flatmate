import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { STYLE_3D } from "@fm/editor";
import { encodePng } from "../src/png";
import { pngPixels } from "./pictures";
import { FIXTURE_DIR, fixtureFaces, fixturePixels, index } from "./fixture-pictures";
import { TOLERANCE } from "./look3d-kit";

// Look's 3D picture held to the painter's frozen pictures (AC-16, real3d.17), half of them per call, so the two test
// files run side by side: `look3d-frozen-even` and `look3d-frozen-odd`.

const AGREE_FACES = 0.995; // AC-16 (real3d.17): away from outlines
const AGREE_WHOLE = 0.97; // AC-16: the whole picture, outlines included
const MAX_MASK = 0.1; // the outline mask's share of the picture
/**
 * The outline mask (real3d.17): pixels where raster3d's outlines change the picture, and a one-pixel border, found by
 * drawing once more with the outlines in another colour.
 */
function outlineMask(mine: Uint8Array, recoloured: Uint8Array, size: number): Uint8Array {
  const edge = new Uint8Array(size * size);
  for (let k = 0; k < size * size; k++) if ([0, 1, 2].some((c) => mine[4 * k + c] !== recoloured[4 * k + c])) edge[k] = 1;
  const mask = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!edge[y * size + x]) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (x + dx >= 0 && y + dy >= 0 && x + dx < size && y + dy < size) mask[(y + dy) * size + x + dx] = 1;
    }
  }
  return mask;
}

/** The shares of pixels within TOLERANCE on every channel, whole and away from `mask`, and a diff picture (red where they differ). */
function agreement(a: Uint8Array, b: Uint8Array, mask: Uint8Array): { whole: number; faces: number; masked: number; diff: Uint8Array } {
  const diff = new Uint8Array(a.length);
  let same = 0;
  let sameFaces = 0;
  let masked = 0;
  for (let i = 0; i < a.length; i += 4) {
    const ok = [0, 1, 2].every((k) => Math.abs((a[i + k] ?? 0) - (b[i + k] ?? 0)) <= TOLERANCE);
    const m = mask[i / 4] === 1;
    if (ok) same++;
    if (m) masked++;
    else if (ok) sameFaces++;
    diff.set(ok ? [a[i] ?? 0, a[i + 1] ?? 0, a[i + 2] ?? 0, 60] : m ? [255, 160, 160, 255] : [255, 0, 0, 255], i);
  }
  const n = a.length / 4;
  return { whole: same / n, faces: sameFaces / (n - masked), masked: masked / n, diff };
}

/** The frozen pictures' files at even (0) or odd (1) places in the index: one test case each (sweep.20). */
export const frozenFiles = (half: 0 | 1): string[] => index.pictures.filter((_, i) => i % 2 === half).map((p) => p.file);

/** Whether raster3d's picture differs from the frozen one in `file`, and where the diffs went. */
export function frozenMismatches(file: string): { failures: string[]; out: string } {
  const failures: string[] = [];
  let out = "";
  for (const p of index.pictures.filter((q) => q.file === file)) {
    const faces = fixtureFaces(p);
    const mine = fixturePixels(p, faces); // the camera the picture was frozen with
    const mask = outlineMask(mine.pixels, fixturePixels(p, faces, { ...STYLE_3D, edge: "#ff00ff" }).pixels, mine.width);
    const frozen = pngPixels(readFileSync(new URL(p.file, FIXTURE_DIR)));
    const { whole, faces: share, masked, diff } = agreement(mine.pixels, frozen.pixels, mask);
    if (share < AGREE_FACES || whole < AGREE_WHOLE || masked > MAX_MASK) {
      out ||= mkdtempSync(join(tmpdir(), "fm-look3d-"));
      writeFileSync(join(out, `diff-${p.file}`), encodePng(mine.width, mine.height, diff));
      writeFileSync(join(out, `mine-${p.file}`), encodePng(mine.width, mine.height, mine.pixels));
      failures.push(`${p.file}: ${(share * 100).toFixed(2)} % away from outlines, ${(whole * 100).toFixed(2)} % whole, mask ${(masked * 100).toFixed(1)} %`);
    }
  }
  return { failures, out };
}
