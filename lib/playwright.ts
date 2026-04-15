import type { Browser, BrowserContext, Page, ViewportSize } from "playwright";

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 } as const satisfies ViewportSize,
  tablet: { width: 820, height: 1180 } as const satisfies ViewportSize,
  mobile: { width: 390, height: 844 } as const satisfies ViewportSize,
};
export type ViewportName = keyof typeof VIEWPORTS;

let browserPromise: Promise<Browser> | null = null;

async function launchBrowser(): Promise<Browser> {
  const { chromium } = await import("playwright");
  try {
    return await chromium.launch({ headless: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (
      message.includes("Executable doesn't exist") ||
      message.includes("playwright install")
    ) {
      throw new Error(
        [
          "Playwright sin Chromium-binær er ikke installert.",
          "Kjør dette en gang i prosjekt-rota:",
          "  bunx playwright install chromium",
          "",
          "Original feilmelding:",
          message,
        ].join("\n"),
      );
    }
    throw err;
  }
}

export async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = launchBrowser();
  }
  return browserPromise;
}

export function getViewport(name: ViewportName): ViewportSize {
  return VIEWPORTS[name];
}

export async function withPage<T>(
  viewport: ViewportName,
  fn: (page: Page, context: BrowserContext) => Promise<T>,
): Promise<T> {
  const browser = await getBrowser();
  const context = await browser.newContext({
    viewport: getViewport(viewport),
    deviceScaleFactor: viewport === "mobile" ? 2 : 1,
    userAgent:
      viewport === "mobile"
        ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1"
        : "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  });
  const page = await context.newPage();
  try {
    return await fn(page, context);
  } finally {
    await context.close();
  }
}

export async function shutdownBrowser(): Promise<void> {
  if (!browserPromise) return;
  try {
    const browser = await browserPromise;
    await browser.close();
  } catch {
    // ignore on shutdown
  } finally {
    browserPromise = null;
  }
}
