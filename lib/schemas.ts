import { z } from "zod";

/** Shared primitives */
export const ViewportEnum = z.enum(["desktop", "mobile", "tablet"]);
export const ReferenceViewportEnum = z.enum(["desktop", "mobile", "both"]);
export const ModeEnum = z.enum(["clone", "enhance", "inspire", "scratch"]);

/** Tool input shapes (Zod raw shapes for McpServer.registerTool) */

export const AnalyzeRepoShape = {
  root: z.string().optional().describe(
    "Absolute path to the repo root. Defaults to process.cwd() when omitted."
  ),
  depth: z.number().int().min(1).max(6).optional().describe(
    "Max directory depth to scan (default 3)."
  ),
} as const;

export const ScrapeReferenceShape = {
  url: z.string().url().describe("Full URL to scrape, including protocol."),
  viewport: ReferenceViewportEnum.optional().describe(
    "Viewport(s) to capture. Default 'desktop'."
  ),
  blockAds: z.boolean().optional().describe(
    "Block common ad/tracker domains during scrape. Default true."
  ),
} as const;

export const SaveDesignShape = {
  html: z.string().min(1).describe("Complete HTML document to persist."),
  prompt: z.string().min(1).describe(
    "Human-readable prompt that produced this design."
  ),
  mode: ModeEnum.describe(
    "Generation mode: clone (1:1 from URL), enhance (improve URL), inspire (borrow style), scratch (no reference)."
  ),
  sourceUrl: z.string().url().optional().describe(
    "Reference URL, if mode != 'scratch'."
  ),
  tags: z.array(z.string()).optional().describe(
    "Free-form tags for retrieval (e.g. ['landing','saas','pricing'])."
  ),
  adoptionBrief: z.string().optional().describe(
    "Markdown-formatted porting checklist for the target framework."
  ),
  baseRunId: z.string().optional().describe(
    "Parent run ID if this save is a refinement of an earlier design."
  ),
  refinePrompt: z.string().optional().describe(
    "Feedback prompt that drove this refinement (only when baseRunId set)."
  ),
} as const;

export const RenderPreviewShape = {
  runId: z.string().min(1).describe("Run ID returned by save_design."),
  viewports: z.array(ViewportEnum).optional().describe(
    "Which viewports to render. Default ['desktop','mobile']."
  ),
} as const;

export const GetDesignShape = {
  runId: z.string().min(1).describe("Run ID to retrieve."),
} as const;

export const ListDesignsShape = {
  query: z.string().optional().describe(
    "Free-text search across prompt, tags, and mode."
  ),
  limit: z.number().int().min(1).max(100).optional().describe(
    "Max results to return. Default 20."
  ),
} as const;

export const RefineDesignShape = {
  baseRunId: z.string().min(1).describe("Run ID of the design to refine."),
  refinePrompt: z.string().min(1).describe(
    "Natural-language feedback describing the desired change."
  ),
} as const;

/** Parsed input types for tool handlers */
export type AnalyzeRepoInput = z.infer<z.ZodObject<typeof AnalyzeRepoShape>>;
export type ScrapeReferenceInput = z.infer<z.ZodObject<typeof ScrapeReferenceShape>>;
export type SaveDesignInput = z.infer<z.ZodObject<typeof SaveDesignShape>>;
export type RenderPreviewInput = z.infer<z.ZodObject<typeof RenderPreviewShape>>;
export type GetDesignInput = z.infer<z.ZodObject<typeof GetDesignShape>>;
export type ListDesignsInput = z.infer<z.ZodObject<typeof ListDesignsShape>>;
export type RefineDesignInput = z.infer<z.ZodObject<typeof RefineDesignShape>>;

/** Persisted run metadata shape */
export const RunMetaSchema = z.object({
  runId: z.string(),
  prompt: z.string(),
  mode: ModeEnum,
  sourceUrl: z.string().url().optional(),
  tags: z.array(z.string()).default([]),
  baseRunId: z.string().optional(),
  refinePrompt: z.string().optional(),
  createdAt: z.string(),
  previewPaths: z
    .object({
      desktop: z.string().optional(),
      mobile: z.string().optional(),
      tablet: z.string().optional(),
    })
    .default({}),
  hasAdoptionBrief: z.boolean().default(false),
});
export type RunMeta = z.infer<typeof RunMetaSchema>;

/** Repo analysis output shape (public contract) */
export const RepoAnalysisSchema = z.object({
  root: z.string(),
  framework: z
    .object({
      name: z.enum([
        "next",
        "react",
        "vue",
        "svelte",
        "astro",
        "remix",
        "nuxt",
        "none",
      ]),
      version: z.string().optional(),
    }),
  styling: z.object({
    tailwind: z.boolean(),
    tailwindConfigPath: z.string().optional(),
    cssVariables: z.array(z.string()).default([]),
  }),
  componentLibrary: z.object({
    shadcn: z.boolean(),
    radix: z.boolean(),
    chakra: z.boolean(),
    mui: z.boolean(),
  }),
  language: z.object({
    typescript: z.boolean(),
    tsconfigPath: z.string().optional(),
  }),
  routes: z.array(z.string()).default([]),
  componentsDir: z.string().optional(),
  packageName: z.string().optional(),
  suggestions: z.array(z.string()).default([]),
});
export type RepoAnalysis = z.infer<typeof RepoAnalysisSchema>;
