import { describe, test, expect } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { saveRun, loadRun } from "../../lib/storage.ts";

async function makeProjectDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "refine-test-"));
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({ name: "refine-fixture" }),
  );
  return dir;
}

describe("refine scaffolding primitives", () => {
  test("saveRun with baseRunId + refinePrompt produces a linked child run", async () => {
    const cwd = await makeProjectDir();
    const base = await saveRun({
      cwd,
      html: "<html><body><h1>original</h1></body></html>",
      prompt: "pricing page",
      mode: "scratch",
      tags: ["landing"],
    });

    const child = await saveRun({
      cwd,
      html: base.meta.runId /* placeholder — real tool copies base html */
        ? "<html><body><h1>original</h1></body></html>"
        : "",
      prompt: `${base.meta.prompt}\n\nRefinement: calmer hero`,
      mode: base.meta.mode,
      tags: base.meta.tags,
      baseRunId: base.meta.runId,
      refinePrompt: "calmer hero",
    });

    expect(child.meta.runId).not.toBe(base.meta.runId);
    expect(child.meta.baseRunId).toBe(base.meta.runId);
    expect(child.meta.refinePrompt).toBe("calmer hero");
    expect(child.meta.prompt).toContain("Refinement: calmer hero");
    expect(child.meta.tags).toEqual(["landing"]);

    const reloaded = await loadRun(child.meta.runId, cwd);
    expect(reloaded.meta.baseRunId).toBe(base.meta.runId);
    expect(reloaded.html).toContain("original");
  });
});
