import { describe, test, expect, afterAll } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, writeFile, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

import { saveRun, loadRun } from "../../lib/storage.ts";
import { withPage, shutdownBrowser } from "../../lib/playwright.ts";

const SAMPLE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Preview fixture</title>
    <style>
      body { margin:0; font-family: system-ui, sans-serif; color: #111; background: #fafafa; }
      .hero { min-height: 100vh; display:grid; place-items:center; padding: 2rem; }
      h1 { font-size: 3rem; margin: 0; letter-spacing: -0.02em; }
      p { max-width: 42ch; margin: 1rem auto 0; color: #555; text-align: center; }
    </style>
  </head>
  <body>
    <main class="hero">
      <div>
        <h1>Webdesign MCP</h1>
        <p>Preview rendering works end-to-end with Playwright chromium.</p>
      </div>
    </main>
  </body>
</html>`;

afterAll(async () => {
  await shutdownBrowser();
});

async function makeProjectDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "webdesign-mcp-render-"));
  await writeFile(
    join(dir, "package.json"),
    JSON.stringify({ name: "render-fixture" }),
  );
  return dir;
}

describe("render preview", () => {
  test("writes two PNGs (desktop + mobile) for a saved run", async () => {
    const cwd = await makeProjectDir();
    const run = await saveRun({
      cwd,
      html: SAMPLE_HTML,
      prompt: "fixture preview",
      mode: "scratch",
    });

    const htmlPath = run.paths.html;
    const desktopOut = join(run.paths.dir, "preview-desktop.png");
    const mobileOut = join(run.paths.dir, "preview-mobile.png");

    await withPage("desktop", async (page) => {
      await page.goto(pathToFileURL(htmlPath).toString(), {
        waitUntil: "networkidle",
      });
      await page.screenshot({ path: desktopOut, fullPage: true });
    });
    await withPage("mobile", async (page) => {
      await page.goto(pathToFileURL(htmlPath).toString(), {
        waitUntil: "networkidle",
      });
      await page.screenshot({ path: mobileOut, fullPage: true });
    });

    expect(existsSync(desktopOut)).toBe(true);
    expect(existsSync(mobileOut)).toBe(true);
    const desktopSize = (await stat(desktopOut)).size;
    const mobileSize = (await stat(mobileOut)).size;
    expect(desktopSize).toBeGreaterThan(1024);
    expect(mobileSize).toBeGreaterThan(1024);

    // Re-load to confirm metadata flow stays consistent
    const loaded = await loadRun(run.meta.runId, cwd);
    expect(loaded.meta.runId).toBe(run.meta.runId);
  }, 60_000);
});
