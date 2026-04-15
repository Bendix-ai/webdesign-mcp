# webdesign-mcp — Utviklingsregler

## Formål
Lokal MCP-server som erstatter aidesigner.ai. Gir Claude Code verktøy for repo-analyse, URL-scraping, HTML-persistens og preview-rendering. Claude Code selv genererer HTML — serveren er et deterministisk primitivlag.

## Tech-stack
- Bun (runtime + test-runner)
- TypeScript strict
- `@modelcontextprotocol/sdk` via stdio-transport
- Playwright chromium for scraping + rendering
- Zod for input-validering
- ULID for run-ID-er

## Kommandoer
- `bun run dev` — start i utvikling (stdio)
- `bun test` — alle tester
- `bun run typecheck` — `tsc --noEmit`
- `bun run install:browsers` — installer Playwright chromium

## Konvensjoner
- 2 spaces indent, ES-moduler, `.js`-ext i imports
- PascalCase for typer/interfaces/konstanter
- camelCase for variabler/funksjoner
- Alle tool-input valideres gjennom Zod først, så konverteres til JSON Schema via `zod-to-json-schema`
- Hvert verktøy i egen fil under `tools/`, shared lib under `lib/`
- Feilmeldinger på norsk når de vises til sluttbruker, engelsk i interne feil/logger

## Teststrategi
- Unit-tester for ren logikk (storage, repo-scan)
- Integrasjonstester for Playwright-verktøy (scrape, render)
- MCP-protokoll-test: `tools/list` returnerer forventet sett

## Før commit
1. `bun run typecheck` grønn
2. `bun test` grønn
3. Manuell sanity-sjekk: `claude mcp add` og `/design`-flyt fungerer
