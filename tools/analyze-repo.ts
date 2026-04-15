import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { AnalyzeRepoShape } from "../lib/schemas.ts";
import { scanRepo } from "../lib/repo-scan.ts";
import { errorResult, jsonResult } from "../lib/tool-result.ts";

export function registerAnalyzeRepo(server: McpServer): void {
  server.registerTool(
    "analyze_repo",
    {
      description:
        "Scan the current project for framework (Next/React/Vue/Svelte/Astro/etc.), Tailwind config, shadcn/Radix presence, TypeScript usage, and routes. Returns a structured JSON summary the caller can feed into HTML generation for repo-aware designs.",
      inputSchema: AnalyzeRepoShape,
    },
    async ({ root, depth }) => {
      try {
        const target = root ?? process.cwd();
        const analysis = await scanRepo(target, depth ?? 3);
        return jsonResult(analysis, `Repo-analyse for ${target}.`);
      } catch (err) {
        return errorResult(
          `analyze_repo feilet: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    },
  );
}
