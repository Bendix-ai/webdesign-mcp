import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

export function textResult(text: string): CallToolResult {
  return {
    content: [{ type: "text", text }],
  };
}

export function errorResult(message: string): CallToolResult {
  return {
    content: [{ type: "text", text: message }],
    isError: true,
  };
}

export function jsonResult(data: unknown, prefix?: string): CallToolResult {
  const body = JSON.stringify(data, null, 2);
  const text = prefix ? `${prefix}\n${body}` : body;
  return {
    content: [{ type: "text", text }],
  };
}

export function notImplemented(toolName: string): CallToolResult {
  return errorResult(
    `Tool '${toolName}' er registrert men ikke implementert ennå. Denne landes i en kommende fase.`,
  );
}
