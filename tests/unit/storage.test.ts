import { describe, test, expect, beforeEach } from "bun:test";
import { mkdtemp, writeFile, rm, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  listRuns,
  loadRun,
  resolveStorageRoot,
  runExists,
  saveRun,
  updatePreviewPaths,
} from "../../lib/storage.ts";

async function makeProjectDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "webdesign-mcp-test-"));
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({ name: "fake-project" }),
    "utf8",
  );
  return dir;
}

describe("storage", () => {
  let cwd: string;

  beforeEach(async () => {
    cwd = await makeProjectDir();
  });

  test("resolves storage root to the nearest package.json", () => {
    const storage = resolveStorageRoot(cwd);
    expect(storage.source).toBe("cwd");
    expect(storage.root).toBe(cwd);
    expect(storage.runsDir).toBe(join(cwd, ".webdesign-mcp", "runs"));
  });

  test("falls back to home dir when no package.json is found", async () => {
    const blankDir = await mkdtemp(join(tmpdir(), "no-pkg-"));
    const storage = resolveStorageRoot(blankDir);
    expect(storage.source).toBe("home");
    await rm(blankDir, { recursive: true, force: true });
  });

  test("saveRun persists HTML + meta and round-trips through loadRun", async () => {
    const run = await saveRun({
      cwd,
      html: "<!doctype html><title>t</title>",
      prompt: "pricing page for saas",
      mode: "scratch",
      tags: ["landing", "saas"],
    });

    expect(run.meta.runId).toMatch(/[0-9A-HJKMNP-TV-Z]{26}/);
    expect(run.meta.mode).toBe("scratch");
    expect(run.meta.hasAdoptionBrief).toBe(false);

    const loaded = await loadRun(run.meta.runId, cwd);
    expect(loaded.html).toContain("<!doctype html>");
    expect(loaded.meta.prompt).toBe("pricing page for saas");
    expect(loaded.meta.tags).toEqual(["landing", "saas"]);
    expect(loaded.adoptionBrief).toBeUndefined();
  });

  test("saveRun writes adoption brief when supplied", async () => {
    const run = await saveRun({
      cwd,
      html: "<html></html>",
      prompt: "x",
      mode: "scratch",
      adoptionBrief: "# Steps\n- port hero",
    });
    const loaded = await loadRun(run.meta.runId, cwd);
    expect(loaded.adoptionBrief).toContain("port hero");
    expect(loaded.meta.hasAdoptionBrief).toBe(true);
  });

  test("listRuns returns saved runs, newest first", async () => {
    await saveRun({ cwd, html: "<html></html>", prompt: "alpha", mode: "scratch" });
    // Forces distinct ULIDs even at same ms tick:
    await new Promise((r) => setTimeout(r, 5));
    await saveRun({ cwd, html: "<html></html>", prompt: "beta", mode: "scratch" });
    const { runs } = await listRuns({ cwd });
    expect(runs.length).toBe(2);
    expect(runs[0]?.prompt).toBe("beta");
    expect(runs[1]?.prompt).toBe("alpha");
  });

  test("listRuns filters by free-text query across prompt and tags", async () => {
    await saveRun({
      cwd,
      html: "<html></html>",
      prompt: "landing for a coffee brand",
      mode: "scratch",
      tags: ["coffee", "landing"],
    });
    await saveRun({
      cwd,
      html: "<html></html>",
      prompt: "dashboard for invoices",
      mode: "scratch",
      tags: ["b2b"],
    });
    const { runs } = await listRuns({ cwd, query: "coffee" });
    expect(runs.length).toBe(1);
    expect(runs[0]?.prompt).toContain("coffee");
  });

  test("runExists reflects saved state", async () => {
    const run = await saveRun({
      cwd,
      html: "<html></html>",
      prompt: "x",
      mode: "scratch",
    });
    expect(await runExists(run.meta.runId, cwd)).toBe(true);
    expect(await runExists("NOT_A_REAL_ID", cwd)).toBe(false);
  });

  test("loadRun throws a useful error for missing IDs", async () => {
    await expect(loadRun("NO_SUCH_RUN", cwd)).rejects.toThrow(/Fant ingen/);
  });

  test("updatePreviewPaths merges paths without clobbering meta", async () => {
    const run = await saveRun({
      cwd,
      html: "<html></html>",
      prompt: "p",
      mode: "scratch",
    });
    const next = await updatePreviewPaths(
      run.meta.runId,
      { desktop: "/tmp/desktop.png" },
      cwd,
    );
    expect(next.previewPaths.desktop).toBe("/tmp/desktop.png");

    const loaded = await loadRun(run.meta.runId, cwd);
    expect(loaded.meta.previewPaths.desktop).toBe("/tmp/desktop.png");
    expect(loaded.meta.prompt).toBe("p");
  });

  test("listRuns is tolerant of unrelated directories in runs folder", async () => {
    const run = await saveRun({
      cwd,
      html: "<html></html>",
      prompt: "ok",
      mode: "scratch",
    });
    // A stray directory with no meta.json should be ignored.
    await mkdir(join(cwd, ".webdesign-mcp", "runs", "stray-dir"), {
      recursive: true,
    });
    const { runs } = await listRuns({ cwd });
    expect(runs.length).toBe(1);
    expect(runs[0]?.runId).toBe(run.meta.runId);
  });
});
