import { pathToFileURL } from "node:url";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { RenderPreviewShape } from "../lib/schemas.ts";
import { loadRun, updatePreviewPaths } from "../lib/storage.ts";
import { withPage, type ViewportName } from "../lib/playwright.ts";
import { errorResult, jsonResult } from "../lib/tool-result.ts";
import { join } from "node:path";

const DEFAULT_VIEWPORTS: readonly ViewportName[] = ["desktop", "mobile"] as const;

export function registerRenderPreview(server: McpServer): void {
  server.registerTool(
    "render_preview",
    {
      description:
        "Open a saved run's HTML in a headless Chromium and write PNG screenshots. Defaults to desktop (1440×900) and mobile (390×844). Returns absolute file paths.",
      inputSchema: RenderPreviewShape,
    },
    async ({ runId, viewports }) => {
      try {
        const run = await loadRun(runId);
        const targets: ViewportName[] =
          viewports && viewports.length > 0
            ? (viewports as ViewportName[])
            : [...DEFAULT_VIEWPORTS];

        const results: Record<string, string> = {};
        for (const vp of targets) {
          const outPath = join(run.paths.dir, `preview-${vp}.png`);
          await withPage(vp, async (page) => {
            await page.goto(pathToFileURL(run.paths.html).toString(), {
              waitUntil: "networkidle",
              timeout: 30_000,
            });
            await page.screenshot({ path: outPath, fullPage: true });
          });
          results[vp] = outPath;
        }

        const updated = await updatePreviewPaths(runId, results);

        return jsonResult(
          {
            runId,
            previewPaths: updated.previewPaths,
            renderedViewports: targets,
          },
          `Rendret ${targets.length} preview(s) for ${runId}.`,
        );
      } catch (err) {
        return errorResult(
          `render_preview feilet: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    },
  );
}
