import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fromStored, upgradeStored, validateDocument } from "@fm/domain";
import { isRecord, parseStoredDocument, unwrap } from "@fm/protocol";
import { SAMPLES } from "../scripts/samples";
import { writeDemoSamples } from "../scripts/demo-samples";
import { seeded } from "./seeded";

// The demo's houses (spec demo): each seeded sample written as `<slug>.json` holding its name and stored document,
// from the seed itself, so the demo's files can't drift from the app's samples.

let out = "";
let scratch = "";
let written: string[] = [];
beforeAll(async () => {
  out = await mkdtemp(join(tmpdir(), "fm-demo-samples-"));
  scratch = await mkdtemp(join(tmpdir(), "fm-demo-seeded-"));
  written = await writeDemoSamples(out);
});
afterAll(async () => {
  await rm(out, { recursive: true, force: true });
  await rm(scratch, { recursive: true, force: true });
});

async function file(slug: string): Promise<{ name: unknown; doc: unknown }> {
  const json: unknown = JSON.parse(await readFile(join(out, `${slug}.json`), "utf8"));
  if (!isRecord(json)) throw new Error(`${slug}.json is not an object`);
  return { name: json.name, doc: json.doc };
}

describe("writeDemoSamples", () => {
  it("writes one file per sample, by slug", async () => {
    const slugs = SAMPLES.map((s) => s.slug).sort();
    expect([...written].sort()).toEqual(slugs);
    expect((await readdir(out)).sort()).toEqual(slugs.map((s) => `${s}.json`));
  });

  it("each file holds its sample's name and a stored document", async () => {
    for (const sample of SAMPLES) {
      const f = await file(sample.slug);
      expect(f.name).toBe(sample.name);
      expect(parseStoredDocument(f.doc)).not.toBeNull();
    }
  });

  it("each document is the project the seed makes", async () => {
    for (const sample of SAMPLES) {
      const stored = parseStoredDocument((await file(sample.slug)).doc);
      if (stored === null) throw new Error(`${sample.slug} has no stored document`);
      expect(unwrap(fromStored(stored))).toEqual(await seeded(sample, scratch));
    }
  });

  it("each document loads and is valid", async () => {
    for (const sample of SAMPLES) {
      const stored = parseStoredDocument((await file(sample.slug)).doc);
      if (stored === null) throw new Error(`${sample.slug} has no stored document`);
      const doc = unwrap(fromStored(upgradeStored(stored)));
      expect(validateDocument(doc).ok).toBe(true);
    }
  });

  it("each slug names its seed file", async () => {
    const seeds = await readdir(new URL("../scripts/samples/", import.meta.url));
    for (const sample of SAMPLES) expect(seeds).toContain(`${sample.slug}.ts`);
  });
});
