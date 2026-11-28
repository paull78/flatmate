// My Home in the demo (spec demo): a frozen copy of the data folder's one project named "My Home", written as
// `{ name, doc }` for `pnpm demo:build`. Refreshed by hand with `pnpm demo:my-home`; the data folder is only read.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { fromStored, upgradeStored, validateDocument } from "@fm/domain";
import type { ProjectRepository } from "../src/app/ports";

export const MY_HOME = "My Home";

export type Copied = { ok: true } | { ok: false; message: string };

/** Writes `outFile` from the one project named "My Home" in `repository` (the folder `dir`); on a refusal writes nothing. */
export async function copyMyHome(repository: ProjectRepository, dir: string, outFile: string): Promise<Copied> {
  const found = (await repository.list()).filter((p) => p.name === MY_HOME);
  if (found.length === 0) return { ok: false, message: `No project named "${MY_HOME}" in ${dir}` };
  if (found.length > 1) return { ok: false, message: `${found.length} projects named "${MY_HOME}" in ${dir}: rename all but one` };
  const state = found[0] === undefined ? null : await repository.load(found[0].id);
  if (state === null) return { ok: false, message: `No project named "${MY_HOME}" in ${dir}` };
  const doc = upgradeStored(state.doc);
  const parsed = fromStored(doc);
  if (!parsed.ok) return { ok: false, message: `${MY_HOME} doesn't load: ${parsed.error.message}` };
  const valid = validateDocument(parsed.value);
  if (!valid.ok) return { ok: false, message: `${MY_HOME} doesn't load: ${valid.error.map((v) => v.message).join("; ")}` };
  await mkdir(dirname(outFile), { recursive: true });
  await writeFile(outFile, `${JSON.stringify({ name: MY_HOME, doc })}\n`);
  return { ok: true };
}
