import { linearCords, trackSpots } from "../../view/symbols/lights";
import { at } from "./sizes";
import type { Appearance, AppearanceTable, Part } from "./types";

// Lights and fans in 3D (lights.12): x across, y from −d/2 (the front) to d/2, z from 0 to h. A hung light's top is
// against what is over it; none gives off light.

/** m: a hung light's stem, a thin rod from its top to what is over its centre (lights.08). */
const STEM = 0.012;

/** The stem from `h` up to `stem` at the centre, when it is longer than 1 cm: drawn, never fitted (lights.16). */
function stemTo(h: number, stem?: number): Part[] {
  if (stem === undefined || stem <= h + 0.01) return [];
  return [{ shape: "cylinder", at: at(-STEM / 2, STEM / 2, -STEM / 2, STEM / 2, h, stem), slot: "metal" }];
}

/** m: a flush ceiling light's metal base, at most this wide, so from above its white diffuser shows round it (lightlook.06). */
const CEILING_BASE = 0.12;

/** A flush ceiling light: a white diffuser, the drawn shape, under a small metal base against the ceiling, and its stem. */
function ceilingLight(w: number, d: number, h: number, stem?: number): Part[] {
  const base = 0.25 * h;
  return [
    ...stemTo(h, stem),
    { shape: "outline", z0: 0, z1: h - base, slot: "plain" },
    disc(Math.min(CEILING_BASE, w, d), h - base, h, "metal"),
  ];
}

/** m: a hung light's canopy against the ceiling, at most this tall and a tenth of its height. */
const canopyOf = (h: number): number => Math.min(0.03, 0.1 * h);

/** A centred cylinder `size` across from z0 to z1. */
const disc = (size: number, z0: number, z1: number, slot: Part["slot"]): Part => ({ shape: "cylinder", at: at(-size / 2, size / 2, -size / 2, size / 2, z0, z1), slot });

/** A hung shade's cord from `from` up to its canopy, and the canopy against the ceiling: drawn above the shade. */
function cordAndCanopy(m: number, from: number, h: number): Part[] {
  const c = canopyOf(h);
  const cord = h - c - from > 0.001 ? [disc(STEM, from, h - c, "metal")] : [];
  return [...cord, disc(0.25 * m, h - c, h, "metal")];
}

/**
 * A globe pendant's parts: an opal globe at the bottom of its height in three bands, its widest the drawn shape, then
 * its cord and canopy. In 3D the globe is its own faces, a sphere (pendant-faces.ts).
 */
function globePendant(w: number, d: number, h: number, stem?: number): Part[] {
  const m = Math.min(w, d);
  const g = Math.min(m, h - canopyOf(h));
  return [
    ...stemTo(h, stem),
    disc(0.7 * m, 0, 0.2 * g, "plain"),
    { shape: "outline", z0: 0.2 * g, z1: 0.8 * g, slot: "plain" },
    disc(0.7 * m, 0.8 * g, g, "plain"),
    ...cordAndCanopy(m, g, h),
  ];
}

/**
 * A dome pendant's parts, for a section's cut and the parts rules: a dark lip, the drawn shape, under a narrower dark
 * top, half as tall as it is wide, then its cord and canopy. In 3D its bowl is its own faces (pendant-faces.ts).
 */
function domePendant(w: number, d: number, h: number, stem?: number): Part[] {
  const m = Math.min(w, d);
  const s = Math.min(0.5 * m, h - canopyOf(h));
  return [
    ...stemTo(h, stem),
    { shape: "outline", z0: 0, z1: 0.35 * s, slot: "dark" },
    disc(0.55 * m, 0.35 * s, s, "dark"),
    ...cordAndCanopy(m, s, h),
  ];
}

/** m: a linear pendant's diffuser strip under its bar, and the bar over it, at most these tall. */
const STRIP = 0.01;
const BAR = 0.035;

/**
 * A linear pendant (lightlook.05): a slim dark bar, its full footprint, over a thin white diffuser strip at the bottom
 * of its height, and at each cord point a thin metal cord up to a small metal canopy; the stems carry the cords on.
 */
function linearPendant(w: number, d: number, h: number, stem?: number): Part[] {
  const strip = Math.min(STRIP, 0.1 * h);
  const bar = strip + Math.min(BAR, 0.3 * h);
  const c = canopyOf(h);
  const canopy = Math.min(0.06, d, w / 3); // a cord is w/6 from its end: the canopy stays inside a short one
  return [
    { shape: "box", at: at(-w / 2, w / 2, -d / 2, d / 2, 0, strip), slot: "plain" },
    { shape: "box", at: at(-w / 2, w / 2, -d / 2, d / 2, strip, bar), slot: "dark" },
    ...linearCords(w).flatMap((x): Part[] => [
      { shape: "cylinder", at: at(x - STEM / 2, x + STEM / 2, -STEM / 2, STEM / 2, bar, h - c), slot: "metal" },
      { shape: "cylinder", at: at(x - canopy / 2, x + canopy / 2, -canopy / 2, canopy / 2, h - c, h), slot: "metal" },
      ...(stem !== undefined && stem > h + 0.01 ? [{ shape: "cylinder", at: at(x - STEM / 2, x + STEM / 2, -STEM / 2, STEM / 2, h, stem), slot: "metal" } satisfies Part] : []),
    ]),
  ];
}

/** A track light: a metal rail along its whole footprint at the top, and a dark spot hung under it at each of its spots. */
function trackLight(w: number, d: number, h: number, stem?: number): Part[] {
  const rail = 0.3 * h;
  const spots = trackSpots(w);
  const size = Math.min(0.8 * d, (0.8 * w) / spots.length);
  return [
    ...stemTo(h, stem),
    { shape: "box", at: at(-w / 2, w / 2, -d / 2, d / 2, h - rail, h), slot: "metal" },
    ...spots.map((x): Part => ({ shape: "cylinder", at: at(x - size / 2, x + size / 2, -size / 2, size / 2, 0, h - rail), slot: "dark" })),
  ];
}

/**
 * A ceiling fan, bottom to top in bands that never overlap (parts AC-03): a white bowl, a metal hub, the blades' sweep
 * as a thin wood disc, and the downrod up to its top; the stem carries the rod on to what is over it.
 */
function ceilingFan(w: number, d: number, h: number, stem?: number): Part[] {
  const hub = 0.12 * Math.min(w, d);
  const bowl = 0.1 * Math.min(w, d);
  const blade = Math.min(0.02, 0.1 * h);
  const mid = 0.45 * h;
  return [
    ...stemTo(h, stem),
    { shape: "cylinder", at: at(-bowl / 2, bowl / 2, -bowl / 2, bowl / 2, 0, 0.25 * h), slot: "plain" },
    { shape: "cylinder", at: at(-hub / 2, hub / 2, -hub / 2, hub / 2, 0.25 * h, mid - blade / 2), slot: "metal" },
    { shape: "outline", z0: mid - blade / 2, z1: mid + blade / 2, slot: "wood" },
    { shape: "cylinder", at: at(-STEM, STEM, -STEM, STEM, mid + blade / 2, h), slot: "metal" },
  ];
}

/** m: a wall light's back plate, against the wall at the piece's back (y = d/2). */
const PLATE = 0.015;

/** A wall light: a white cylinder its full height in front of a small metal back plate. */
function wallLight(w: number, d: number, h: number): Part[] {
  const plate = Math.min(PLATE, 0.3 * d);
  const c = Math.min(w, d - plate);
  return [
    { shape: "box", at: at(-w / 2, w / 2, d / 2 - plate, d / 2, 0.25 * h, 0.75 * h), slot: "metal" },
    { shape: "cylinder", at: at(-c / 2, c / 2, -d / 2, -d / 2 + c, 0, h), slot: "plain" },
  ];
}

/**
 * A candle sconce: a metal back plate across its width, and per candle (two when it is 0.30 m wide or more) an arm out
 * to a metal holder, a white candle on it and a small linen shade over it.
 */
function candleSconce(w: number, d: number, h: number): Part[] {
  const plate = Math.min(PLATE, 0.3 * d);
  const xs = w >= 0.3 ? [-w / 4, w / 4] : [0];
  const shade = Math.min(d - plate, w / xs.length);
  const yc = -d / 2 + shade / 2;
  const holder = 0.4 * shade;
  const candle = 0.25 * shade;
  const arm = Math.min(0.015, 0.1 * h);
  const each = xs.flatMap((x): Part[] => [
    { shape: "cylinder", at: at(x - holder / 2, x + holder / 2, yc - holder / 2, yc + holder / 2, 0, 0.15 * h), slot: "metal" },
    { shape: "box", at: at(x - arm / 2, x + arm / 2, yc + holder / 2, d / 2 - plate, 0.1 * h, 0.1 * h + arm), slot: "metal" },
    { shape: "box", at: at(x - candle / 2, x + candle / 2, yc - candle / 2, yc + candle / 2, 0.15 * h, 0.55 * h), slot: "plain" },
    { shape: "cylinder", at: at(x - shade / 2, x + shade / 2, yc - shade / 2, yc + shade / 2, 0.55 * h, h), slot: "linen" },
  ]);
  return [{ shape: "box", at: at(-w / 2, w / 2, d / 2 - plate, d / 2, 0.2 * h, 0.5 * h), slot: "metal" }, ...each];
}

/** A shaded floor lamp: a dark base disc, a metal stem and a linen drum shade, the drawn shape, at its top. */
function floorLamp(w: number, d: number, h: number): Part[] {
  const m = Math.min(w, d);
  const base = Math.min(0.03, 0.05 * h);
  const drum = Math.min(0.3, 0.25 * h);
  return [
    disc(0.6 * m, 0, base, "dark"),
    disc(Math.min(0.025, 0.1 * m), base, h - drum, "metal"),
    { shape: "outline", z0: h - drum, z1: h, slot: "linen" },
  ];
}

/**
 * A tripod lamp's parts, for a section's cut and the parts rules: a thin wood ring at the floor where its legs spread
 * (the drawn shape), three upright wood legs and a linen drum. In 3D its legs splay (own faces, lights.12).
 */
function tripodLamp(w: number, d: number, h: number): Part[] {
  const m = Math.min(w, d);
  const foot = Math.min(0.01, 0.02 * h);
  const drum = Math.min(0.3, 0.25 * h);
  const leg = Math.min(0.03, 0.1 * m);
  const legs = [0, 1, 2].map((k): Part => {
    const a = (2 * Math.PI * k) / 3 - Math.PI / 2;
    const [x, y] = [0.25 * m * Math.cos(a), 0.25 * m * Math.sin(a)];
    return { shape: "box", at: at(x - leg / 2, x + leg / 2, y - leg / 2, y + leg / 2, foot, h - drum), slot: "wood" };
  });
  return [{ shape: "outline", z0: 0, z1: foot, slot: "wood" }, ...legs, disc(0.6 * m, h - drum, h, "linen")];
}

export const LIGHTS: AppearanceTable = new Map<string, Appearance>([
  ["ceilingLight", (_c, w, d, h, _options, _arms, stem) => ceilingLight(w, d, h, stem)],
  ["globePendant", (_c, w, d, h, _options, _arms, stem) => globePendant(w, d, h, stem)],
  ["domePendant", (_c, w, d, h, _options, _arms, stem) => domePendant(w, d, h, stem)],
  ["linearPendant", (_c, w, d, h, _options, _arms, stem) => linearPendant(w, d, h, stem)],
  ["trackLight", (_c, w, d, h, _options, _arms, stem) => trackLight(w, d, h, stem)],
  ["ceilingFan", (_c, w, d, h, _options, _arms, stem) => ceilingFan(w, d, h, stem)],
  ["wallLight", (_c: string, w: number, d: number, h: number) => wallLight(w, d, h)],
  ["candleSconce", (_c: string, w: number, d: number, h: number) => candleSconce(w, d, h)],
  ["floorLamp", (_c: string, w: number, d: number, h: number) => floorLamp(w, d, h)],
  ["tripodLamp", (_c: string, w: number, d: number, h: number) => tripodLamp(w, d, h)],
]);
