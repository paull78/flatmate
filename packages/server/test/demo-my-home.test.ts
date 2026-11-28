import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fromStored, upgradeStored, validateDocument } from "@fm/domain";
import { isRecord, parseStoredDocument, unwrap, type StoredDocument } from "@fm/protocol";
import { createJsonFileRepository } from "../src/adapters/json-file-repository";
import { copyMyHome } from "../scripts/demo-my-home";
import { SAMPLES } from "../scripts/samples";
import { seedProject } from "../scripts/seed-kit";

// My Home in the demo (spec demo): the data folder's one project named "My Home", copied as `{ name, doc }` for the
// demo build, or a plain refusal that writes nothing.

let data = "";
let out = "";
beforeEach(async () => {
  data = await mkdtemp(join(tmpdir(), "fm-my-home-data-"));
  out = join(await mkdtemp(join(tmpdir(), "fm-my-home-out-")), "my-home.json");
});
afterEach(async () => {
  await rm(data, { recursive: true, force: true });
  await rm(join(out, ".."), { recursive: true, force: true });
});

const studio = SAMPLES[0];
let seeds = 0;

/** A project named `name` in the data folder, drawn as the first sample, with its stored document changed by `edit`. */
async function project(name: string, edit: (doc: StoredDocument) => StoredDocument = (d) => d): Promise<void> {
  if (studio === undefined) throw new Error("no sample");
  const repo = createJsonFileRepository(data);
  const meta = await seedProject(repo, `seed ${seeds++}`, studio.steps(), studio.prefix); // seedProject reuses a name
  const state = await repo.load(meta.id);
  if (state === null) throw new Error("not saved");
  await repo.save({ ...state, meta: { ...state.meta, name }, doc: edit(state.doc) });
}

async function written(): Promise<{ name: unknown; doc: unknown }> {
  const json: unknown = JSON.parse(await readFile(out, "utf8"));
  if (!isRecord(json)) throw new Error("not an object");
  return { name: json.name, doc: json.doc };
}

const exists = async (file: string) => readFile(file).then(() => true, () => false);

describe("copyMyHome", () => {
  it("copies the one My Home", async () => {
    await project("My Home");
    await project("Cabin");
    expect(await copyMyHome(createJsonFileRepository(data), data, out)).toEqual({ ok: true });
    const f = await written();
    expect(f.name).toBe("My Home");
    const stored = parseStoredDocument(f.doc);
    if (stored === null) throw new Error("no stored document");
    expect(validateDocument(unwrap(fromStored(upgradeStored(stored)))).ok).toBe(true);
  });

  it("none: refused, naming the folder", async () => {
    await project("Cabin");
    expect(await copyMyHome(createJsonFileRepository(data), data, out)).toEqual({ ok: false, message: `No project named "My Home" in ${data}` });
    expect(await exists(out)).toBe(false);
  });

  it("several: refused with the count", async () => {
    await project("My Home");
    await project("My Home");
    expect(await copyMyHome(createJsonFileRepository(data), data, out)).toEqual({
      ok: false,
      message: `2 projects named "My Home" in ${data}: rename all but one`,
    });
    expect(await exists(out)).toBe(false);
  });

  it("doesn't load: refused with the reason", async () => {
    await project("My Home", (doc) => {
      const wall = Object.values(doc.walls)[0];
      if (wall === undefined) throw new Error("no wall");
      return { ...doc, walls: { ...doc.walls, zz: { ...wall, id: "zz", a: "nope" } } }; // a wall to a missing joint
    });
    const r = await copyMyHome(createJsonFileRepository(data), data, out);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/^My Home doesn't load: .+/);
    expect(await exists(out)).toBe(false);
  });

  it("an existing file is kept on a refusal", async () => {
    await writeFile(out, "the last good copy");
    expect((await copyMyHome(createJsonFileRepository(data), data, out)).ok).toBe(false);
    expect(await readFile(out, "utf8")).toBe("the last good copy");
  });
});
