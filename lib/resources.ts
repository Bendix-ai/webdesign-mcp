import { ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { listRuns, loadRun } from "./storage.ts";

export function registerRunResources(server: McpServer): void {
  const template = new ResourceTemplate("webdesign://run/{runId}", {
    list: async () => {
      const { runs } = await listRuns({ limit: 100 });
      return {
        resources: runs.map((r) => ({
          uri: `webdesign://run/${r.runId}`,
          name: `${r.runId.slice(-6)} — ${truncate(r.prompt, 80)}`,
          description: `${r.mode} · ${r.createdAt}${
            r.tags.length ? " · " + r.tags.join(", ") : ""
          }`,
          mimeType: "text/html",
        })),
      };
    },
    complete: {
      runId: async (partial: string) => {
        const { runs } = await listRuns({ limit: 100 });
        return runs
          .map((r) => r.runId)
          .filter((id) => id.startsWith(partial));
      },
    },
  });

  server.registerResource(
    "webdesign-run",
    template,
    {
      title: "Saved webdesign-mcp run",
      description:
        "HTML + metadata artifact persisted by save_design. URI pattern: webdesign://run/<runId>.",
      mimeType: "text/html",
    },
    async (uri, variables) => {
      const rawRunId = variables["runId"];
      const runId = Array.isArray(rawRunId) ? rawRunId[0] : rawRunId;
      if (!runId) {
        throw new Error(`Missing runId in URI '${uri.toString()}'.`);
      }
      const run = await loadRun(runId);
      return {
        contents: [
          {
            uri: uri.toString(),
            mimeType: "text/html",
            text: run.html,
          },
          {
            uri: `${uri.toString()}#meta`,
            mimeType: "application/json",
            text: JSON.stringify(run.meta, null, 2),
          },
          ...(run.adoptionBrief
            ? [
                {
                  uri: `${uri.toString()}#adoption`,
                  mimeType: "text/markdown",
                  text: run.adoptionBrief,
                },
              ]
            : []),
        ],
      };
    },
  );
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : s.slice(0, n - 1) + "…";
}
