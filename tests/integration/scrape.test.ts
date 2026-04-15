import { describe, test, expect, afterAll } from "bun:test";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

import { shutdownBrowser, withPage } from "../../lib/playwright.ts";

const FIXTURE_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Ref site for scraper</title>
<meta name="description" content="A fixture page">
<style>
  :root { --brand: #1a73e8; --radius: 12px; --space-md: 16px; }
  body { font-family: 'Inter', system-ui, sans-serif; color: #111; background: #f7f8fb; margin:0; }
  .hero { padding: 48px 24px; text-align:center; }
  h1 { font-size: 48px; color: #0b1020; margin:0; }
  p.subcopy { font-size: 18px; color: #3a3f55; max-width: 54ch; margin: 16px auto 0; }
  .cta { margin-top: 24px; padding: 12px 20px; border-radius: 12px; background: #1a73e8; color: white; border: 0; }
</style>
</head>
<body>
<main role="main">
  <section class="hero" aria-label="hero">
    <h1>Build faster with webdesign-mcp</h1>
    <p class="subcopy">Local MCP server that gives Claude Code deterministic primitives for design workflows — no API keys, no credits.</p>
    <button class="cta">Get started</button>
  </section>
</main>
</body>
</html>`;

let serverUrl: string;
const server = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(FIXTURE_HTML);
});
await new Promise<void>((resolve) =>
  server.listen(0, "127.0.0.1", () => {
    const addr = server.address() as AddressInfo;
    serverUrl = `http://127.0.0.1:${addr.port}/`;
    resolve();
  }),
);

afterAll(async () => {
  await shutdownBrowser();
  server.close();
});

describe("scrape_reference via tool internals", () => {
  test("extracts title, tokens, outline, and screenshot from a local fixture", async () => {
    const { scrapeOneForTest } = await import("./scrape-helpers.ts");
    const result = await scrapeOneForTest(serverUrl);

    expect(result.meta.title).toContain("Ref site");
    expect(result.meta.headline).toContain("Build faster");
    expect(result.meta.subcopy).toContain("Local MCP");

    // At least 4 distinct-ish CSS tokens are surfaced
    const totalTokenTypes =
      (result.tokens.colors.length > 0 ? 1 : 0) +
      (result.tokens.backgrounds.length > 0 ? 1 : 0) +
      (result.tokens.fonts.length > 0 ? 1 : 0) +
      (result.tokens.fontSizes.length > 0 ? 1 : 0) +
      (result.tokens.radii.length > 0 ? 1 : 0) +
      (result.tokens.cssVariables.length > 0 ? 1 : 0);
    expect(totalTokenTypes).toBeGreaterThanOrEqual(4);

    expect(result.tokens.cssVariables.some((v) => v === "--brand")).toBe(true);
    expect(result.outline.length).toBeGreaterThan(3);
    expect(result.outline.some((line) => line.includes("h1"))).toBe(true);
    expect(existsSync(result.screenshot)).toBe(true);
  }, 60_000);
});

// Keep a focused sanity test that tool wiring still compiles at runtime
describe("scrape_reference smoke", () => {
  test("withPage can navigate and read document.title", async () => {
    await withPage("desktop", async (page) => {
      await page.goto(serverUrl, { waitUntil: "networkidle" });
      const title = await page.title();
      expect(title).toContain("Ref site");
    });
  }, 60_000);
});
