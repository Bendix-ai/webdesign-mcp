import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { ulid } from "ulid";

import { RunMetaSchema, type RunMeta } from "./schemas.ts";

const RUNS_DIRNAME = ".webdesign-mcp";
const HTML_FILENAME = "index.html";
const META_FILENAME = "meta.json";
const ADOPTION_FILENAME = "adoption-brief.md";

export interface StorageRoot {
  readonly root: string;
  readonly runsDir: string;
  readonly source: "cwd" | "home";
}

/**
 * Find the storage root for runs:
 * - If `cwd` (or an ancestor) contains `package.json`, anchor there.
 * - Otherwise fall back to `~/.webdesign-mcp/` in the user's home dir.
 * Deterministic and pure — safe to call repeatedly.
 */
export function resolveStorageRoot(cwd: string = process.cwd()): StorageRoot {
  const projectRoot = findProjectRoot(cwd);
  if (projectRoot) {
    return {
      root: projectRoot,
      runsDir: join(projectRoot, RUNS_DIRNAME, "runs"),
      source: "cwd",
    };
  }
  const home = homedir();
  return {
    root: home,
    runsDir: join(home, RUNS_DIRNAME, "runs"),
    source: "home",
  };
}

function findProjectRoot(start: string): string | null {
  let current = resolve(start);
  while (true) {
    if (existsSync(join(current, "package.json"))) return current;
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
}

export interface SaveInput {
  html: string;
  prompt: string;
  mode: RunMeta["mode"];
  sourceUrl?: string;
  tags?: string[];
  adoptionBrief?: string;
  baseRunId?: string;
  refinePrompt?: string;
  cwd?: string;
}

export interface SavedRun {
  meta: RunMeta;
  paths: {
    dir: string;
    html: string;
    meta: string;
    adoption?: string;
  };
  storage: StorageRoot;
}

export async function saveRun(input: SaveInput): Promise<SavedRun> {
  const storage = resolveStorageRoot(input.cwd);
  const runId = ulid();
  const dir = join(storage.runsDir, runId);
  await mkdir(dir, { recursive: true });

  const meta: RunMeta = RunMetaSchema.parse({
    runId,
    prompt: input.prompt,
    mode: input.mode,
    sourceUrl: input.sourceUrl,
    tags: input.tags ?? [],
    baseRunId: input.baseRunId,
    refinePrompt: input.refinePrompt,
    createdAt: new Date().toISOString(),
    previewPaths: {},
    hasAdoptionBrief: Boolean(input.adoptionBrief),
  });

  const htmlPath = join(dir, HTML_FILENAME);
  const metaPath = join(dir, META_FILENAME);
  await atomicWrite(htmlPath, input.html);
  await atomicWrite(metaPath, JSON.stringify(meta, null, 2));

  let adoptionPath: string | undefined;
  if (input.adoptionBrief) {
    adoptionPath = join(dir, ADOPTION_FILENAME);
    await atomicWrite(adoptionPath, input.adoptionBrief);
  }

  return {
    meta,
    paths: { dir, html: htmlPath, meta: metaPath, adoption: adoptionPath },
    storage,
  };
}

export interface LoadedRun {
  meta: RunMeta;
  html: string;
  adoptionBrief?: string;
  paths: {
    dir: string;
    html: string;
    meta: string;
    adoption?: string;
  };
  storage: StorageRoot;
}

export async function loadRun(
  runId: string,
  cwd: string = process.cwd(),
): Promise<LoadedRun> {
  const storage = resolveStorageRoot(cwd);
  const dir = join(storage.runsDir, runId);
  const metaPath = join(dir, META_FILENAME);
  const htmlPath = join(dir, HTML_FILENAME);

  if (!existsSync(metaPath)) {
    throw new Error(
      `Fant ingen kjøring med ID '${runId}' under ${storage.runsDir}. Sjekk at du står i samme prosjekt som da designet ble lagret.`,
    );
  }

  const metaRaw = await readFile(metaPath, "utf8");
  const meta = RunMetaSchema.parse(JSON.parse(metaRaw));
  const html = await readFile(htmlPath, "utf8");

  const adoptionPath = join(dir, ADOPTION_FILENAME);
  let adoptionBrief: string | undefined;
  if (existsSync(adoptionPath)) {
    adoptionBrief = await readFile(adoptionPath, "utf8");
  }

  return {
    meta,
    html,
    adoptionBrief,
    paths: {
      dir,
      html: htmlPath,
      meta: metaPath,
      adoption: adoptionBrief ? adoptionPath : undefined,
    },
    storage,
  };
}

export interface ListQuery {
  query?: string;
  limit?: number;
  cwd?: string;
}

export interface RunSummary extends RunMeta {
  dir: string;
}

export async function listRuns(opts: ListQuery = {}): Promise<{
  runs: RunSummary[];
  storage: StorageRoot;
}> {
  const storage = resolveStorageRoot(opts.cwd);
  if (!existsSync(storage.runsDir)) {
    return { runs: [], storage };
  }
  const entries = await readdir(storage.runsDir, { withFileTypes: true });
  const metas: RunSummary[] = [];
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const dir = join(storage.runsDir, entry.name);
    const metaPath = join(dir, META_FILENAME);
    if (!existsSync(metaPath)) continue;
    try {
      const raw = await readFile(metaPath, "utf8");
      const parsed = RunMetaSchema.parse(JSON.parse(raw));
      metas.push({ ...parsed, dir });
    } catch {
      // Skip corrupt runs silently; surface in doctor command later.
    }
  }

  const query = opts.query?.trim().toLowerCase();
  const filtered = query
    ? metas.filter((m) => {
        const haystack = [
          m.prompt,
          m.mode,
          m.sourceUrl ?? "",
          ...m.tags,
        ]
          .join(" ")
          .toLowerCase();
        return haystack.includes(query);
      })
    : metas;

  filtered.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const limit = opts.limit ?? 20;
  return { runs: filtered.slice(0, limit), storage };
}

export async function updatePreviewPaths(
  runId: string,
  previewPaths: Partial<RunMeta["previewPaths"]>,
  cwd: string = process.cwd(),
): Promise<RunMeta> {
  const existing = await loadRun(runId, cwd);
  const next: RunMeta = {
    ...existing.meta,
    previewPaths: { ...existing.meta.previewPaths, ...previewPaths },
  };
  await atomicWrite(existing.paths.meta, JSON.stringify(next, null, 2));
  return next;
}

export async function atomicWrite(path: string, data: string): Promise<void> {
  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(tmp, data, "utf8");
  // Rename is atomic on POSIX for same filesystem.
  const { rename } = await import("node:fs/promises");
  await rename(tmp, path);
}

export async function runExists(
  runId: string,
  cwd: string = process.cwd(),
): Promise<boolean> {
  const storage = resolveStorageRoot(cwd);
  const metaPath = join(storage.runsDir, runId, META_FILENAME);
  try {
    const info = await stat(metaPath);
    return info.isFile();
  } catch {
    return false;
  }
}
