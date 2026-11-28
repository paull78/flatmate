import { resolve } from "node:path";
import { writeDemoSamples } from "./demo-samples";

// `pnpm demo:build` runs this to put the samples next to the demo build (spec demo): `tsx scripts/run-demo-samples.ts <outDir>`.
const outDir = process.argv[2];
if (outDir === undefined) {
  console.error("usage: tsx scripts/run-demo-samples.ts <outDir>");
  process.exit(1);
}
const written = await writeDemoSamples(resolve(outDir));
console.log(`${resolve(outDir)}: wrote ${written.map((s) => `${s}.json`).join(", ")}.`);
