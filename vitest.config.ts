import { relative } from "node:path";
import { BaseSequencer, type TestSpecification } from "vitest/node";
import { defineConfig } from "vitest/config";

// One run over every package (`pnpm test`): each package stays a project with its own config, so `pnpm --filter <pkg>
// test` still works, and one pool of workers shares all the test files instead of each package waiting for the last.

/**
 * Vitest's own order runs the projects one after another by name, slowest file first only within each, so a package's
 * slow picture files start late and end the run alone. This order takes the slowest files of the last run first,
 * whatever their package; files not timed yet first of all.
 */
class SlowestFirst extends BaseSequencer {
  override sort(files: TestSpecification[]): Promise<TestSpecification[]> {
    const time = (f: TestSpecification): number => {
      const key = `${f.project.name}:${relative(this.ctx.config.root, f.moduleId)}`;
      return this.ctx.cache.getFileTestResults(key)?.duration ?? Infinity;
    };
    return Promise.resolve([...files].sort((a, b) => time(b) - time(a)));
  }
}

export default defineConfig({ test: { projects: ["packages/*", "scripts"], sequence: { sequencer: SlowestFirst } } });
