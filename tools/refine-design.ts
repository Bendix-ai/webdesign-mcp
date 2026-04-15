import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { RefineDesignShape } from "../lib/schemas.ts";
import { loadRun, saveRun } from "../lib/storage.ts";
import { errorResult, jsonResult } from "../lib/tool-result.ts";

export function registerRefineDesign(server: McpServer): void {
  server.registerTool(
    "refine_design",
    {
      description:
        "Start a refinement of an existing design. Copies the base run's HTML into a new run with `baseRunId` and `refinePrompt` recorded in metadata. Returns the new run's ID and file paths so the caller can edit the HTML in place and then call render_preview.",
      inputSchema: RefineDesignShape,
    },
    async ({ baseRunId, refinePrompt }) => {
      try {
        const base = await loadRun(baseRunId);
        const nextPrompt = `${base.meta.prompt}\n\nRefinement: ${refinePrompt}`;
        const created = await saveRun({
          html: base.html,
          prompt: nextPrompt,
          mode: base.meta.mode,
          sourceUrl: base.meta.sourceUrl,
          tags: base.meta.tags,
          baseRunId,
          refinePrompt,
        });

        return jsonResult(
          {
            newRunId: created.meta.runId,
            baseRunId,
            refinePrompt,
            paths: created.paths,
            nextSteps: [
              `Edit ${created.paths.html} in place to apply the refinement.`,
              `Then call render_preview(${created.meta.runId}) to regenerate PNG previews.`,
              `Optionally update adoption brief by re-saving via save_design with baseRunId set.`,
            ],
          },
          `Refinement-run opprettet: ${created.meta.runId} (basert på ${baseRunId}).`,
        );
      } catch (err) {
        return errorResult(
          err instanceof Error ? err.message : String(err),
        );
      }
    },
  );
}
