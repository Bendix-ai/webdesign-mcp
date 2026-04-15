import { mkdir, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { ulid } from "ulid";

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ScrapeReferenceShape } from "../lib/schemas.ts";
import { withPage, type ViewportName } from "../lib/playwright.ts";
import { errorResult, jsonResult } from "../lib/tool-result.ts";

const AD_DOMAINS = [
  "doubleclick.net",
  "googletagmanager.com",
  "google-analytics.com",
  "googlesyndication.com",
  "facebook.net",
  "hotjar.com",
  "segment.io",
  "mixpanel.com",
  "amplitude.com",
  "analytics.tiktok.com",
  "clarity.ms",
];

type ScrapeOutput = {
  url: string;
  capturedAt: string;
  viewport: ViewportName;
  meta: {
    title: string;
    description?: string;
    headline?: string;
    subcopy?: string;
  };
  tokens: {
    colors: Array<{ value: string; count: number }>;
    backgrounds: Array<{ value: string; count: number }>;
    fonts: string[];
    fontSizes: Array<{ value: string; count: number }>;
    spacingScale: string[];
    radii: string[];
    cssVariables: string[];
  };
  outline: string[];
  screenshot: string;
};

export function registerScrapeReference(server: McpServer): void {
  server.registerTool(
    "scrape_reference",
    {
      description:
        "Fetch a reference URL with headless Chromium. Returns a trimmed DOM outline, extracted CSS tokens (colors, typography, spacing), a screenshot path, and meta (title, hero copy). For clone/enhance/inspire workflows.",
      inputSchema: ScrapeReferenceShape,
    },
    async ({ url, viewport, blockAds }) => {
      try {
        const viewports: ViewportName[] =
          viewport === "both"
            ? ["desktop", "mobile"]
            : viewport === "mobile"
              ? ["mobile"]
              : ["desktop"];

        const outDir = await prepareScrapeDir();
        const shouldBlock = blockAds !== false;

        const results: ScrapeOutput[] = [];
        for (const vp of viewports) {
          const snap = await scrapeOnce({
            url,
            viewport: vp,
            outDir,
            blockAds: shouldBlock,
          });
          results.push(snap);
        }

        const summary = results.length === 1 ? results[0] : { captures: results };
        return jsonResult(
          summary,
          `Scrapet ${url} (${results.length} viewport${results.length === 1 ? "" : "s"}).`,
        );
      } catch (err) {
        return errorResult(
          `scrape_reference feilet: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    },
  );
}

async function prepareScrapeDir(): Promise<string> {
  const base = existsSync(join(process.cwd(), "package.json"))
    ? join(process.cwd(), ".webdesign-mcp", "scrapes")
    : join(homedir(), ".webdesign-mcp", "scrapes");
  try {
    await mkdir(base, { recursive: true });
    return base;
  } catch {
    const fallback = join(tmpdir(), "webdesign-mcp-scrapes");
    await mkdir(fallback, { recursive: true });
    return fallback;
  }
}

async function scrapeOnce(args: {
  url: string;
  viewport: ViewportName;
  outDir: string;
  blockAds: boolean;
}): Promise<ScrapeOutput> {
  const { url, viewport, outDir, blockAds } = args;
  const id = ulid();
  const screenshotPath = join(outDir, `${id}-${viewport}.png`);
  const rawHtmlPath = join(outDir, `${id}-${viewport}.html`);

  return await withPage(viewport, async (page, context) => {
    if (blockAds) {
      await context.route("**/*", (route) => {
        const host = new URL(route.request().url()).hostname;
        if (AD_DOMAINS.some((dom) => host.endsWith(dom))) {
          return route.abort();
        }
        return route.continue();
      });
    }

    await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    const extracted = await page.evaluate(() => {
      const doc = document;

      const countMap = (values: string[]): Array<{ value: string; count: number }> => {
        const counts = new Map<string, number>();
        for (const v of values) {
          if (!v) continue;
          counts.set(v, (counts.get(v) ?? 0) + 1);
        }
        return Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([value, count]) => ({ value, count }));
      };

      const toList = (values: string[]): string[] =>
        Array.from(new Set(values.filter(Boolean))).slice(0, 12);

      const colors: string[] = [];
      const backgrounds: string[] = [];
      const fontFamilies: string[] = [];
      const fontSizes: string[] = [];
      const spacing: string[] = [];
      const radii: string[] = [];

      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
      let node: Node | null = walker.nextNode();
      let visited = 0;
      while (node && visited < 1200) {
        const el = node as Element;
        const cs = getComputedStyle(el);
        if (cs.color) colors.push(cs.color);
        const bg = cs.backgroundColor;
        if (bg && bg !== "rgba(0, 0, 0, 0)" && bg !== "transparent") {
          backgrounds.push(bg);
        }
        if (cs.fontFamily) fontFamilies.push(cs.fontFamily.split(",")[0]?.trim() ?? "");
        if (cs.fontSize) fontSizes.push(cs.fontSize);
        if (cs.padding) spacing.push(...cs.padding.split(" "));
        if (cs.margin) spacing.push(...cs.margin.split(" "));
        if (cs.borderRadius) radii.push(cs.borderRadius);
        visited += 1;
        node = walker.nextNode();
      }

      const rootStyles = getComputedStyle(doc.documentElement);
      const cssVars: string[] = [];
      for (let i = 0; i < rootStyles.length; i += 1) {
        const prop = rootStyles.item(i);
        if (prop && prop.startsWith("--")) cssVars.push(prop);
      }

      const title = doc.title?.trim() ?? "";
      const description =
        doc
          .querySelector('meta[name="description"]')
          ?.getAttribute("content")
          ?.trim() ?? undefined;

      const headlineEl = doc.querySelector("h1");
      const headline = headlineEl?.textContent?.trim().slice(0, 200);
      let subcopy: string | undefined;
      const searchRoot = headlineEl?.parentElement ?? doc.body;
      const paras = Array.from(searchRoot.querySelectorAll("p")).slice(0, 5);
      for (const p of paras) {
        const text = p.textContent?.trim() ?? "";
        if (text.length > 30 && text.length < 400) {
          subcopy = text;
          break;
        }
      }

      const outline: string[] = [];
      const outlineWalker = doc.createTreeWalker(
        doc.body,
        NodeFilter.SHOW_ELEMENT,
      );
      let o: Node | null = outlineWalker.nextNode();
      let oCount = 0;
      const computeDepth = (el: Element): number => {
        let d = 0;
        let p: Element | null = el.parentElement;
        while (p && p !== doc.body) {
          d += 1;
          p = p.parentElement;
        }
        return d;
      };
      while (o && oCount < 500) {
        const el = o as Element;
        const tag = el.tagName.toLowerCase();
        if (
          ["script", "style", "noscript", "svg", "path"].includes(tag)
        ) {
          o = outlineWalker.nextNode();
          continue;
        }
        const role = el.getAttribute("role");
        const ariaLabel = el.getAttribute("aria-label");
        const classList = Array.from(el.classList).slice(0, 3).join(".");
        const depth = computeDepth(el);
        const indent = "  ".repeat(Math.min(depth, 10));
        const parts: string[] = [tag];
        if (classList) parts.push(`.${classList}`);
        if (role) parts.push(`[role=${role}]`);
        if (ariaLabel) parts.push(`[aria-label="${ariaLabel.slice(0, 40)}"]`);
        const directText =
          Array.from(el.childNodes)
            .filter((c) => c.nodeType === Node.TEXT_NODE)
            .map((c) => c.textContent?.trim() ?? "")
            .join(" ")
            .slice(0, 80);
        if (directText) parts.push(`// ${directText}`);
        outline.push(indent + parts.join(" "));
        oCount += 1;
        o = outlineWalker.nextNode();
      }

      return {
        title,
        description,
        headline,
        subcopy,
        tokens: {
          colors: countMap(colors),
          backgrounds: countMap(backgrounds),
          fonts: toList(fontFamilies),
          fontSizes: countMap(fontSizes),
          spacingScale: toList(spacing),
          radii: toList(radii),
          cssVariables: toList(cssVars),
        },
        outline,
      };
    });

    const html = await page.content();
    await writeFile(rawHtmlPath, html, "utf8");
    await page.screenshot({ path: screenshotPath, fullPage: false });

    return {
      url,
      capturedAt: new Date().toISOString(),
      viewport,
      meta: {
        title: extracted.title,
        description: extracted.description,
        headline: extracted.headline,
        subcopy: extracted.subcopy,
      },
      tokens: extracted.tokens,
      outline: extracted.outline,
      screenshot: screenshotPath,
    };
  });
}
