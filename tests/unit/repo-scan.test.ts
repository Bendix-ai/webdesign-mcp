import { describe, test, expect } from "bun:test";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { scanRepo } from "../../lib/repo-scan.ts";

const FIXTURES_ROOT = join(import.meta.dir, "..", "fixtures");

describe("repo-scan", () => {
  test("detects Next.js + Tailwind + shadcn + Radix + TypeScript", async () => {
    const analysis = await scanRepo(join(FIXTURES_ROOT, "next-shadcn"));
    expect(analysis.framework.name).toBe("next");
    expect(analysis.framework.version).toBe("14.2.3");
    expect(analysis.styling.tailwind).toBe(true);
    expect(analysis.styling.tailwindConfigPath).toBeDefined();
    expect(analysis.styling.cssVariables.length).toBeGreaterThanOrEqual(5);
    expect(analysis.componentLibrary.shadcn).toBe(true);
    expect(analysis.componentLibrary.radix).toBe(true);
    expect(analysis.componentLibrary.chakra).toBe(false);
    expect(analysis.language.typescript).toBe(true);
    expect(analysis.componentsDir).toContain("components");
    expect(analysis.routes.length).toBeGreaterThan(0);
    expect(analysis.routes.some((r) => r.includes("pricing"))).toBe(true);
    expect(analysis.packageName).toBe("fixture-next-shadcn");
    expect(
      analysis.suggestions.some((s) => s.toLowerCase().includes("tailwind")),
    ).toBe(true);
  });

  test("returns framework 'react' and no shadcn for a plain Vite project", async () => {
    const analysis = await scanRepo(join(FIXTURES_ROOT, "plain-vite"));
    expect(analysis.framework.name).toBe("react");
    expect(analysis.styling.tailwind).toBe(false);
    expect(analysis.componentLibrary.shadcn).toBe(false);
    expect(analysis.componentLibrary.radix).toBe(false);
    expect(analysis.language.typescript).toBe(false);
  });

  test("returns framework 'none' and helpful suggestions for bare directory", async () => {
    const bare = await mkdtemp(join(tmpdir(), "bare-"));
    await writeFile(join(bare, "package.json"), JSON.stringify({ name: "x" }));
    const analysis = await scanRepo(bare);
    expect(analysis.framework.name).toBe("none");
    expect(analysis.styling.tailwind).toBe(false);
    expect(analysis.routes).toEqual([]);
    expect(
      analysis.suggestions.some((s) => s.toLowerCase().includes("framework")),
    ).toBe(true);
  });
});
