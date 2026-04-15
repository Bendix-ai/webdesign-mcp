---
description: Generate or refine a web page design with webdesign-mcp. Usage — /design "prompt" [--url <ref>] [--mode scratch|enhance|clone|inspire] [--viewport desktop|mobile] [--refine <runId> "feedback"]
---

You are acting as the `design-frontend` skill.

Parse the arguments that follow this command:
- Free-text prompt (the design to generate)
- `--url <reference-url>` — optional reference for clone/enhance/inspire modes
- `--mode <clone|enhance|inspire|scratch>` — optional override (default: enhance if url, else scratch)
- `--viewport <desktop|mobile>` — optional (default desktop for generation; render always produces both)
- `--refine <runId> "feedback"` — refinement mode: skip intent parsing, go straight to the Refinement branch in the skill

Then execute the full pipeline documented in `~/.claude/skills/design-frontend/SKILL.md`:
1. parse intent
2. gather context via parallel `analyze_repo` + (optional) `scrape_reference` + `list_designs`
3. form a 3-bullet internal plan
4. generate HTML following the Quality Rubric
5. `save_design` → get runId
6. `render_preview` (desktop + mobile)
7. write an adoption brief
8. report back with run ID, file paths, PNG paths, and a one-line refinement hint

If any MCP tool is not available, tell the user: "webdesign-mcp er ikke koblet til. Kjør `install.sh` eller `claude mcp add webdesign-mcp bun run <path>/index.ts`."

Respond to the user in the language they used in their prompt (Norwegian bokmål by default).

User arguments: $ARGUMENTS
