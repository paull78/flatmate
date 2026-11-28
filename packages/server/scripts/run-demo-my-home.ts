import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createJsonFileRepository } from "../src/adapters/json-file-repository";
import { copyMyHome } from "./demo-my-home";

// `pnpm demo:my-home` (spec demo): refreshes `demo/my-home.json` at the repo root from the data folder, `DATA_DIR` as the
// server reads it (default `./data`, from packages/server).
const dataDir = resolve(process.env.DATA_DIR ?? "./data");
const outFile = fileURLToPath(new URL("../../../demo/my-home.json", import.meta.url));
// The repository's list makes a missing folder; this copy only reads, so a missing folder is a refusal.
const isDir = await stat(dataDir).then((s) => s.isDirectory(), () => false);
const copied = isDir ? await copyMyHome(createJsonFileRepository(dataDir), dataDir, outFile) : { ok: false as const, message: `No data folder at ${dataDir}` };
if (!copied.ok) {
  console.error(copied.message);
  process.exit(1);
}
console.log(`${outFile}: written from ${dataDir}.`);
