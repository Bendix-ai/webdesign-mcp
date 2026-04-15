import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ListDesignsShape } from "../lib/schemas.ts";
import { listRuns } from "../lib/storage.ts";
import { errorResult, jsonResult } from "../lib/tool-result.ts";

export function registerListDesigns(server: McpServer): void {
  server.registerTool(
    "list_designs",
    {
      description:
        "List saved designs in the current project's `.webdesign-mcp/runs/` with prompt, mode, tags, and timestamps. Supports free-text search.",
      inputSchema: ListDesignsShape,
    },
    async (input) => {
      try {
        const { runs, storage } = await listRuns(input);
        const summary = runs.map((r) => ({
          runId: r.runId,
          prompt: r.prompt,
          mode: r.mode,
          tags: r.tags,
          sourceUrl: r.sourceUrl,
          createdAt: r.createdAt,
          hasPreviews:
            Boolean(r.previewPaths.desktop) ||
            Boolean(r.previewPaths.mobile) ||
            Boolean(r.previewPaths.tablet),
          baseRunId: r.baseRunId,
        }));
        return jsonResult(
          {
            storageSource: storage.source,
            storageRoot: storage.root,
            count: summary.length,
            runs: summary,
          },
          summary.length === 0
            ? "Ingen lagrede design funnet."
            : `Fant ${summary.length} design.`,
        );
      } catch (err) {
        return errorResult(
          `list_designs feilet: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    },
  );
}
