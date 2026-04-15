---
name: design-frontend
description: Generate and iterate on web page designs (HTML + Tailwind) with repo-aware context. Use when the user asks to design, mock up, prototype, or "lage en landingsside / side / webdesign / UI", clone or redesign a URL, create a hero/pricing/dashboard page, or iterate on a previously generated design. Also triggered by the /design slash command.
---

# design-frontend

Workflow brain for webdesign-mcp. When invoked, compose the MCP tools below into a deterministic pipeline that produces a saved HTML artifact with PNG previews and an adoption brief — all with **no API keys, no credits**. The model doing the generation is the client LLM (you), not a hidden fine-tune.

## Available MCP tools (on the `webdesign-mcp` server)

- `analyze_repo({ root?, depth? })` — returns framework, Tailwind config, shadcn/Radix presence, CSS tokens, routes, suggestions
- `scrape_reference({ url, viewport?, blockAds? })` — returns DOM outline, CSS tokens, screenshot, title/headline/subcopy
- `save_design({ html, prompt, mode, sourceUrl?, tags?, adoptionBrief?, baseRunId?, refinePrompt? })` — persists to `.webdesign-mcp/runs/<id>/`, returns runId + paths
- `render_preview({ runId, viewports? })` — PNG at desktop 1440×900 and mobile 390×844 (default)
- `get_design({ runId })` — returns HTML + meta
- `list_designs({ query?, limit? })` — list saved runs for stylistic continuity
- `refine_design({ baseRunId, refinePrompt })` — starts a refinement run with copied HTML; edit the returned `paths.html` in place

## Pipeline — follow these steps in order

### 1. Parse intent
Extract from user input:
- `prompt` (required): what to design
- `mode`: `clone` | `enhance` | `inspire` | `scratch`. Infer: URL present → `enhance` (default), URL absent → `scratch`.
- `url`: reference URL if provided
- `viewport`: `desktop` (default) or `mobile`
- `baseRunId`: if the user says "refin/forbedre/iterer på <id>" or used `/design --refine <id>`

If the user asks for a refinement, jump to **Refinement branch** below.

### 2. Gather context — parallel tool calls
Call simultaneously:
- `analyze_repo()` — always
- `scrape_reference({ url })` — if URL provided
- `list_designs({ query: <2-3 keywords from prompt>, limit: 5 })` — for style continuity

### 3. Internal plan (3 bullets, do not write yet)
Before writing a single tag, decide:
- **Layout**: which sections in what order (hero → features → cta, or variant)
- **Token strategy**: primary/accent/neutrals. Derive from `scrape_reference.tokens` if `mode != scratch`, else derive from repo's CSS variables or pick a considered palette.
- **Components**: if `analyze_repo.componentLibrary.shadcn` → use shadcn class recipes; otherwise vanilla Tailwind

### 4. Generate the HTML

Single-file HTML. **Use Tailwind via the Play CDN for the preview** (`<script src="https://cdn.tailwindcss.com"></script>`). In the adoption brief, tell the user how to port to the repo's Tailwind build.

Follow the **Quality Rubric** below — it's not optional.

### 5. Persist and render — sequential

```
save_design({ html, prompt, mode, sourceUrl?, tags })
  → { runId, paths }
render_preview({ runId })
  → { previewPaths: { desktop, mobile } }
```

### 6. Write the adoption brief
A short markdown document (~10–20 lines) answering:
- What framework does this target?
- Which file(s) should the user create?
- Which tokens map to what?
- Which components exist in the repo and should be swapped in (e.g. replace `<button class="...">` with `<Button variant="default">`)?
- What's left as TODO?

Save it:
```
save_design({
  html: <same html>,
  prompt: <same prompt>,
  mode, sourceUrl,
  tags,
  adoptionBrief: <markdown>,
  baseRunId: <previous runId>  // marks this as a follow-up that augments meta
})
```
Or, simpler: write the adoption brief to `<paths.dir>/adoption-brief.md` directly via the Edit/Write tool.

### 7. Report to the user
2–4 lines, in Norwegian if the user wrote Norwegian:
- Run ID + path
- Desktop + mobile PNG paths
- One-line summary of what was designed
- Hint: "Refin med `/design --refine <runId> <feedback>`"

## Refinement branch
1. `get_design({ runId: <baseRunId> })` — see current HTML
2. `refine_design({ baseRunId, refinePrompt })` → returns `newRunId` and `paths.html` containing a copy of the base HTML
3. Edit the HTML file at `paths.html` directly via the Edit tool to apply the refinement (preserve layout, adjust per feedback)
4. `render_preview({ runId: newRunId })`
5. Update adoption brief if needed
6. Report to user: new run ID, preview paths, what changed

## Quality Rubric — non-negotiable

### Typography
- Base font size 16px, modular scale 1.25 (text-base → text-xl → text-2xl → text-4xl → text-5xl)
- Max **3 weights** (e.g. 400, 500, 700). Never use 9 different weights.
- Line-height: `leading-tight` for display (hero H1), `leading-relaxed` for body
- Letter-spacing: `-0.02em` for large display text, default for body

### Contrast
- Body text ≥ WCAG AA against its background
- Labels, captions ≥18px hit AAA
- Do not put mid-gray on light gray

### Spacing
- Base unit 4px (Tailwind default). Pick one section rhythm (e.g. `py-24`) and reuse. Don't mix `py-12` and `py-10` as siblings.
- Max content width: `max-w-6xl mx-auto` for content-heavy, `max-w-4xl` for marketing copy

### Color
- Max 1 primary, 1 accent, 5 neutrals (white, 3 grays, black/near-black)
- Use `scrape_reference` tokens verbatim when `mode != scratch`; map to Tailwind arbitrary values like `bg-[#1a73e8]` when no built-in matches
- Avoid pure black text (`text-slate-900` is almost always better than `text-black`)
- No more than one gradient per page, and only if purposeful

### Layout
- Mobile-first. Tailwind breakpoints: `sm md lg`. Default to single-column then expand.
- Explicit `max-w-*` on content wrappers. Never let paragraphs stretch across a 1440px viewport.
- `container mx-auto px-6 lg:px-8` is a safe default for section content wrappers.

### Components — when shadcn detected
Use these class recipes verbatim (adapt color via token):
- Primary button: `inline-flex items-center justify-center rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow hover:bg-primary/90 transition`
- Secondary button: `inline-flex items-center justify-center rounded-md border border-input bg-background px-5 py-2.5 text-sm font-medium hover:bg-accent hover:text-accent-foreground`
- Card: `rounded-xl border bg-card text-card-foreground shadow-sm`
- Input: `flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`

### Accessibility
- `<main>`, `<nav aria-label>`, `<section aria-labelledby>` with visible H2 anchoring each section
- `focus-visible:ring-2` on all interactive elements
- Images get `alt` — write real alt text, not "image of"
- Respect `prefers-reduced-motion` on any animation

### No slop
- **No** emoji icons — use Lucide/Heroicons class or inline SVG paths
- **No** Lorem Ipsum — write realistic copy based on the prompt
- **No** 20 gradient orbs, 15 buttons, 9 tabs. Restraint wins.
- **No** hard-coded hex values when a repo token exists (`bg-[#1a73e8]` loses to `bg-brand` when the repo has `--brand`)

## Few-shot patterns

### Hero section (single-column)
```html
<section class="relative isolate overflow-hidden">
  <div class="container mx-auto px-6 py-24 lg:py-32 lg:px-8">
    <div class="mx-auto max-w-3xl text-center">
      <p class="text-sm font-medium uppercase tracking-wider text-slate-500">Ny prising</p>
      <h1 class="mt-4 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-6xl">Headline som lover én konkret ting</h1>
      <p class="mt-6 text-lg leading-8 text-slate-600">Undertekst på én setning som beskriver hvordan, for hvem, og hvorfor det er annerledes enn alternativene.</p>
      <div class="mt-8 flex items-center justify-center gap-4">
        <a href="#" class="inline-flex items-center justify-center rounded-md bg-slate-900 px-5 py-3 text-sm font-medium text-white shadow hover:bg-slate-800 transition">Kom i gang</a>
        <a href="#" class="inline-flex items-center justify-center rounded-md border border-slate-300 bg-white px-5 py-3 text-sm font-medium text-slate-900 hover:bg-slate-50 transition">Se demo</a>
      </div>
    </div>
  </div>
</section>
```

### Feature grid (3-up)
```html
<section class="border-t border-slate-200">
  <div class="container mx-auto px-6 py-24 lg:px-8">
    <h2 class="text-center text-3xl font-semibold tracking-tight text-slate-900">Hvorfor team velger oss</h2>
    <div class="mt-16 grid gap-10 sm:grid-cols-2 lg:grid-cols-3">
      <!-- three feature cards, each a single short headline + 2-line copy, no icons unless they're real Lucide SVGs -->
    </div>
  </div>
</section>
```

### Pricing (3-tier)
```html
<section class="bg-slate-50">
  <div class="container mx-auto px-6 py-24 lg:px-8">
    <div class="mx-auto max-w-2xl text-center">
      <h2 class="text-3xl font-semibold tracking-tight text-slate-900">Enkel prising</h2>
      <p class="mt-4 text-slate-600">Ingen overraskelser. Bytt plan når du vil.</p>
    </div>
    <div class="mx-auto mt-16 grid max-w-5xl gap-6 lg:grid-cols-3">
      <!-- Starter, Pro (highlighted via ring-2 ring-slate-900), Team -->
      <!-- Each: name, price, 4-6 bullet features, CTA -->
    </div>
  </div>
</section>
```

## Output discipline
- One HTML file, self-contained, including `<meta charset>`, `<meta viewport>`, Tailwind CDN script, and minimal custom CSS only when Tailwind utilities can't express it.
- Comment the TOP of `<body>` with a 1-line summary: `<!-- Generated by webdesign-mcp · mode: scratch · prompt: "..." -->`
- In your reply to the user, never paste the HTML. Reference the file path. Let `get_design` or the resource URI serve it when needed.
