# webdesign-mcp

Gratis, lokal MCP-server som gir Claude Code samme type webdesign-flyt som aidesigner.ai — men uten kreditter, API-nøkler eller tredjeparts-tjenester. Opus 4.6 genererer HTML, serveren gir deterministiske primitiver.

## Hva du får

- **Slash-kommando `/design`** — ett entry-point for å lage, klone eller raffinere webdesign
- **Skill `design-frontend`** — workflow-hjerne med kvalitetsrubrikk og few-shot-eksempler
- **MCP-server med 7 verktøy**:
  - `analyze_repo` — oppdager Next/React/Vue, Tailwind, shadcn, ruter, CSS-tokens
  - `scrape_reference` — Playwright-scraper en URL: DOM-outline, CSS-tokens, screenshot
  - `save_design` — lagrer HTML + meta til `.webdesign-mcp/runs/<id>/`
  - `render_preview` — PNG desktop (1440×900) + mobil (390×844)
  - `get_design`, `list_designs` — retrieval
  - `refine_design` — itererer på eksisterende design
- **MCP-resources** — hver lagret run eksponert som `webdesign://run/<id>`

## Installasjon

Krav: [bun](https://bun.sh) ≥ 1.1, [Claude Code](https://claude.com/claude-code) ≥ 2.0.

```bash
cd /Users/bjarne/Claude/Utviklingsprosjekter/webdesign-mcp
./install.sh
```

Det installerer dependencies, laster ned Playwright Chromium, registrerer MCP-serveren i Claude Codes user-scope og kopierer skill + kommando til `~/.claude/`.

Verifiser:

```bash
claude mcp list | grep webdesign-mcp
```

Du skal se `✓ Connected`.

## Bruk

### Fra bunnen av

```text
/design "landingsside for en norsk kaffeabonnementstjeneste"
```

### Inspirert av en referanse

```text
/design "prising-side for norsk SaaS, 3 tiers" --url stripe.com --mode inspire
```

Modus:
- `clone` — nær 1:1 av referansen
- `enhance` — behold mål og struktur, forbedre eksekveringen (standard når `--url` er satt)
- `inspire` — lån stil, men lag noe nytt (standard hvis ingen URL)
- `scratch` — ignorer eventuell URL

### Raffinering

```text
/design --refine 01HXYZABC... "gjør hero roligere og flytt CTA til høyre"
```

### Artefakter

Hver kjøring lagres i det aktuelle prosjektets `.webdesign-mcp/runs/<ulid>/`:

```
01HXYZABC.../
├── index.html             # ferdig HTML med Tailwind CDN
├── meta.json              # prompt, mode, tags, tidspunkt, referanse-URL
├── preview-desktop.png    # 1440×900 screenshot
├── preview-mobile.png     # 390×844 screenshot
└── adoption-brief.md      # porting-sjekkliste for målrammeverket
```

## Arkitekturpremiss

Claude Code støtter ikke MCP sampling, så serveren inneholder ingen LLM. Alt generering skjer i klientens Opus 4.6 via skill-instruksjonene. Fordeler:

- **Gratis** — går på din eksisterende Claude-plan
- **Høyere kvalitet** — Opus 4.6 vs. en liten fin-tuned modell
- **Ingen lekkasje** — ingen prompter sendes til tredjepart utenom selve URL-scrapingen
- **Transparent** — du kan lese SKILL.md og se nøyaktig hvilke regler som styrer genereringen

## Utvikling

```bash
bun run typecheck        # tsc --noEmit
bun test                 # alle tester (unit + integration)
bun test tests/unit/     # kun unit-tester
bun run dev              # kjør stdio-serveren direkte
```

Se `CLAUDE.md` for konvensjoner.

## Lisens

MIT. Bruk, modifiser, del videre.
