import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { SaveDesignShape } from "../lib/schemas.ts";
import { saveRun } from "../lib/storage.ts";
import { errorResult, jsonResult } from "../lib/tool-result.ts";

export function registerSaveDesign(server: McpServer): void {
  server.registerTool(
    "save_design",
    {
      description:
        "Persist a generated HTML design to `.webdesign-mcp/runs/<id>/` with metadata and (optional) adoption brief. Returns the run ID used by other tools.",
      inputSchema: SaveDesignShape,
    },
    async (input) => {
      try {
        const run = await saveRun(input);
        return jsonResult(
          {
            runId: run.meta.runId,
            paths: run.paths,
            storageSource: run.storage.source,
            storageRoot: run.storage.root,
            createdAt: run.meta.createdAt,
          },
          `Lagret design ${run.meta.runId}.`,
        );
      } catch (err) {
        return errorResult(
          `save_design feilet: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    },
  );
}
