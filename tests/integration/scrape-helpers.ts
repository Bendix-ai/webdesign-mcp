import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ulid } from "ulid";

import { withPage, type ViewportName } from "../../lib/playwright.ts";

/**
 * Test-only helper that mirrors the scraping logic inside tools/scrape-reference.ts.
 *
 * Kept separate so the test suite can exercise the extraction primitives without
 * spinning up a full MCP server. Any logic change in tools/scrape-reference.ts
 * should be reflected here (or this helper can be refactored to share code via a
 * shared lib in a later pass).
 */
export async function scrapeOneForTest(
  url: string,
  viewport: ViewportName = "desktop",
): Promise<{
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
}> {
  const outDir = await mkdtemp(join(tmpdir(), "scrape-helper-"));
  const screenshot = join(outDir, `${ulid()}-${viewport}.png`);

  return withPage(viewport, async (page) => {
    await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 });
    const data = await page.evaluate(() => {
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
      const outlineWalker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT);
      let o: Node | null = outlineWalker.nextNode();
      let oCount = 0;
      while (o && oCount < 500) {
        const el = o as Element;
        const tag = el.tagName.toLowerCase();
        if (["script", "style", "noscript", "svg", "path"].includes(tag)) {
          o = outlineWalker.nextNode();
          continue;
        }
        const classList = Array.from(el.classList).slice(0, 3).join(".");
        outline.push(`${tag}${classList ? "." + classList : ""}`);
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
    await page.screenshot({ path: screenshot, fullPage: false });
    return {
      meta: {
        title: data.title,
        description: data.description,
        headline: data.headline,
        subcopy: data.subcopy,
      },
      tokens: data.tokens,
      outline: data.outline,
      screenshot,
    };
  });
}
