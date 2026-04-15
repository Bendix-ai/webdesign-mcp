import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { GetDesignShape } from "../lib/schemas.ts";
import { loadRun } from "../lib/storage.ts";
import { errorResult, jsonResult } from "../lib/tool-result.ts";

export function registerGetDesign(server: McpServer): void {
  server.registerTool(
    "get_design",
    {
      description:
        "Fetch a saved design by run ID. Returns the HTML, metadata, and paths to any rendered previews.",
      inputSchema: GetDesignShape,
    },
    async ({ runId }) => {
      try {
        const run = await loadRun(runId);
        return jsonResult(
          {
            meta: run.meta,
            paths: run.paths,
            html: run.html,
            adoptionBrief: run.adoptionBrief ?? null,
          },
          `Hentet design ${run.meta.runId}.`,
        );
      } catch (err) {
        return errorResult(
          err instanceof Error ? err.message : String(err),
        );
      }
    },
  );
}
