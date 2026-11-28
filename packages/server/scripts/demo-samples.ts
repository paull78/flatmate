// The demo's houses (spec demo): every seeded sample written as `<slug>.json`, `{ name, doc }` with its stored document,
// seeded here into a scratch folder so the files always match the app's samples.
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createJsonFileRepository } from "../src/adapters/json-file-repository";
import { SAMPLES } from "./samples";
import { seedSamples } from "./seed-samples";

/** Writes each sample into `outDir` (made if missing); returns the slugs written. */
export async function writeDemoSamples(outDir: string): Promise<string[]> {
  const scratch = await mkdtemp(join(tmpdir(), "fm-demo-seed-"));
  try {
    const repository = createJsonFileRepository(scratch);
    const added = await seedSamples(repository);
    await mkdir(outDir, { recursive: true });
    const written: string[] = [];
    for (const meta of added) {
      const sample = SAMPLES.find((s) => s.name === meta.name);
      const state = await repository.load(meta.id);
      if (!sample || !state) throw new Error(`Sample "${meta.name}" was not seeded`);
      await writeFile(join(outDir, `${sample.slug}.json`), JSON.stringify({ name: sample.name, doc: state.doc }));
      written.push(sample.slug);
    }
    return written;
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}
