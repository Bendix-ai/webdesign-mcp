import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { registerSaveDesign } from "./save-design.ts";
import { registerGetDesign } from "./get-design.ts";
import { registerListDesigns } from "./list-designs.ts";
import { registerAnalyzeRepo } from "./analyze-repo.ts";
import { registerRenderPreview } from "./render-preview.ts";
import { registerScrapeReference } from "./scrape-reference.ts";
import { registerRefineDesign } from "./refine-design.ts";

export function registerAllTools(server: McpServer): void {
  registerSaveDesign(server);
  registerGetDesign(server);
  registerListDesigns(server);
  registerAnalyzeRepo(server);
  registerRenderPreview(server);
  registerScrapeReference(server);
  registerRefineDesign(server);
}
