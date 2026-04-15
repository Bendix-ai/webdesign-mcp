#!/usr/bin/env bash
set -euo pipefail

# webdesign-mcp installer
# - Installs node_modules with bun
# - Downloads Playwright Chromium
# - Copies skill + slash-command to ~/.claude/
# - Registers the MCP server with `claude mcp add`

PROJECT_DIR="$( cd -- "$( dirname -- "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )"
SKILL_DIR="$HOME/.claude/skills/design-frontend"
COMMAND_FILE="$HOME/.claude/commands/design.md"

say() { printf "\033[1;34m[webdesign-mcp]\033[0m %s\n" "$1"; }

# 1. Requirements
if ! command -v bun >/dev/null 2>&1; then
  echo "bun is required. Install via https://bun.sh" >&2
  exit 1
fi
if ! command -v claude >/dev/null 2>&1; then
  echo "claude CLI not found. Install Claude Code first: https://claude.com/claude-code" >&2
  exit 1
fi

# 2. Install node_modules
say "Installerer dependencies (bun install)…"
cd "$PROJECT_DIR"
bun install --silent

# 3. Install Playwright Chromium
say "Installerer Playwright Chromium…"
bunx playwright install chromium

# 4. Register MCP server on user scope
# Scope 'user' = available in all repos. Requires Claude Code ≥ 2.0.
say "Registrerer MCP-server i user scope…"
if claude mcp list 2>/dev/null | grep -q "webdesign-mcp"; then
  say "  Server eksisterer allerede. Oppdaterer kommando…"
  claude mcp remove webdesign-mcp --scope user 2>/dev/null || claude mcp remove webdesign-mcp 2>/dev/null || true
fi
claude mcp add webdesign-mcp --scope user -- bun run "$PROJECT_DIR/index.ts"

# 5. Install skill
mkdir -p "$SKILL_DIR"
cp "$PROJECT_DIR/skill-templates/SKILL.md" "$SKILL_DIR/SKILL.md"
say "Skill installert → $SKILL_DIR/SKILL.md"

# 6. Install slash command
mkdir -p "$(dirname "$COMMAND_FILE")"
cp "$PROJECT_DIR/skill-templates/commands-design.md" "$COMMAND_FILE"
say "Slash-kommando installert → $COMMAND_FILE"

# 7. Sanity check
say "Klart. Verifiserer med 'claude mcp list':"
claude mcp list | grep webdesign-mcp || {
  echo "ADVARSEL: webdesign-mcp ble ikke funnet i mcp list. Sjekk feilmelding over." >&2
  exit 1
}

cat <<'EOF'

[OK] webdesign-mcp er klar.

Kjør i en ny Claude Code-sesjon:
  /design "landingsside for en norsk kaffeabonnementstjeneste, la deg inspirere av stripe.com"

Artefakter lagres i det aktuelle prosjektets .webdesign-mcp/runs/<id>/.
EOF
