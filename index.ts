#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";

import { registerAllTools } from "./tools/index.ts";
import { registerRunResources } from "./lib/resources.ts";

const server = new McpServer(
  {
    name: "webdesign-mcp",
    version: "0.1.0",
  },
  {
    capabilities: {
      tools: {},
      resources: {},
    },
  },
);

registerAllTools(server);
registerRunResources(server);

const transport = new StdioServerTransport();
await server.connect(transport);

// stderr logging only (stdout is reserved for stdio protocol)
console.error("[webdesign-mcp] stdio server ready");

const shutdown = async (signal: string): Promise<void> => {
  console.error(`[webdesign-mcp] received ${signal}, closing`);
  try {
    await server.close();
  } finally {
    process.exit(0);
  }
};
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("SIGTERM", () => void shutdown("SIGTERM"));
