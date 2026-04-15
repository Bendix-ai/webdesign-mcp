import { existsSync } from "node:fs";
import { readFile, readdir, stat } from "node:fs/promises";
import { join, relative } from "node:path";

import { RepoAnalysisSchema, type RepoAnalysis } from "./schemas.ts";

interface PackageJsonLike {
  name?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

const FRAMEWORK_SIGNALS: Array<{
  name: RepoAnalysis["framework"]["name"];
  packages: string[];
}> = [
  { name: "next", packages: ["next"] },
  { name: "nuxt", packages: ["nuxt"] },
  { name: "remix", packages: ["@remix-run/react", "@remix-run/node"] },
  { name: "astro", packages: ["astro"] },
  { name: "svelte", packages: ["svelte", "@sveltejs/kit"] },
  { name: "vue", packages: ["vue"] },
  { name: "react", packages: ["react"] },
];

const COMPONENT_SIGNALS = {
  radix: ["@radix-ui/react-dialog", "@radix-ui/react-slot", "@radix-ui/react-popover"],
  chakra: ["@chakra-ui/react"],
  mui: ["@mui/material", "@mui/joy"],
};

export async function scanRepo(root: string, depth = 3): Promise<RepoAnalysis> {
  const pkg = await readPackageJson(root);
  const deps = {
    ...(pkg?.dependencies ?? {}),
    ...(pkg?.devDependencies ?? {}),
    ...(pkg?.peerDependencies ?? {}),
  };

  const framework = detectFramework(deps);
  const styling = await detectStyling(root, deps);
  const componentLibrary = detectComponentLibrary(root, deps);
  const language = detectLanguage(root);
  const componentsDir = await findComponentsDir(root);
  const routes = await detectRoutes(root, framework.name, depth);

  const analysis: RepoAnalysis = RepoAnalysisSchema.parse({
    root,
    framework,
    styling,
    componentLibrary,
    language,
    routes,
    componentsDir,
    packageName: pkg?.name,
    suggestions: buildSuggestions({
      framework,
      styling,
      componentLibrary,
      language,
    }),
  });
  return analysis;
}

async function readPackageJson(root: string): Promise<PackageJsonLike | null> {
  const path = join(root, "package.json");
  if (!existsSync(path)) return null;
  try {
    const raw = await readFile(path, "utf8");
    return JSON.parse(raw) as PackageJsonLike;
  } catch {
    return null;
  }
}

function detectFramework(deps: Record<string, string>): RepoAnalysis["framework"] {
  for (const signal of FRAMEWORK_SIGNALS) {
    for (const pkg of signal.packages) {
      const version = deps[pkg];
      if (version) {
        return { name: signal.name, version: cleanVersion(version) };
      }
    }
  }
  return { name: "none" };
}

function cleanVersion(v: string): string {
  return v.replace(/^[\^~>=<]+/, "").trim();
}

async function detectStyling(
  root: string,
  deps: Record<string, string>,
): Promise<RepoAnalysis["styling"]> {
  const tailwindDep = Boolean(deps["tailwindcss"]);
  const configCandidates = [
    "tailwind.config.ts",
    "tailwind.config.js",
    "tailwind.config.cjs",
    "tailwind.config.mjs",
  ];
  let tailwindConfigPath: string | undefined;
  for (const name of configCandidates) {
    const path = join(root, name);
    if (existsSync(path)) {
      tailwindConfigPath = path;
      break;
    }
  }
  const cssVariables = await extractCssVariables(root);
  return {
    tailwind: tailwindDep || Boolean(tailwindConfigPath),
    tailwindConfigPath,
    cssVariables,
  };
}

async function extractCssVariables(root: string): Promise<string[]> {
  const candidates = [
    "app/globals.css",
    "src/app/globals.css",
    "src/styles/globals.css",
    "styles/globals.css",
    "src/index.css",
    "app/index.css",
  ];
  for (const rel of candidates) {
    const path = join(root, rel);
    if (!existsSync(path)) continue;
    try {
      const css = await readFile(path, "utf8");
      const matches = css.match(/--[a-z0-9-]+/gi) ?? [];
      const unique = Array.from(new Set(matches));
      return unique.slice(0, 60);
    } catch {
      continue;
    }
  }
  return [];
}

function detectComponentLibrary(
  root: string,
  deps: Record<string, string>,
): RepoAnalysis["componentLibrary"] {
  const shadcnMarkers = [
    "components.json",
    "src/components/ui",
    "components/ui",
    "app/components/ui",
  ];
  const shadcn = shadcnMarkers.some((p) => existsSync(join(root, p)));

  const has = (pkgs: string[]) => pkgs.some((p) => Boolean(deps[p]));

  return {
    shadcn,
    radix: has(COMPONENT_SIGNALS.radix),
    chakra: has(COMPONENT_SIGNALS.chakra),
    mui: has(COMPONENT_SIGNALS.mui),
  };
}

function detectLanguage(root: string): RepoAnalysis["language"] {
  const tsconfigs = ["tsconfig.json", "tsconfig.base.json"];
  for (const name of tsconfigs) {
    const path = join(root, name);
    if (existsSync(path)) {
      return { typescript: true, tsconfigPath: path };
    }
  }
  return { typescript: false };
}

async function findComponentsDir(root: string): Promise<string | undefined> {
  const candidates = [
    "src/components",
    "components",
    "app/components",
    "src/app/components",
    "src/ui",
  ];
  for (const rel of candidates) {
    const path = join(root, rel);
    if (existsSync(path)) {
      try {
        const info = await stat(path);
        if (info.isDirectory()) return path;
      } catch {
        continue;
      }
    }
  }
  return undefined;
}

async function detectRoutes(
  root: string,
  framework: RepoAnalysis["framework"]["name"],
  depth: number,
): Promise<string[]> {
  const roots: string[] = [];
  switch (framework) {
    case "next":
      roots.push("app", "src/app", "pages", "src/pages");
      break;
    case "nuxt":
    case "svelte":
    case "remix":
    case "astro":
      roots.push("app", "src/app", "src/routes", "pages", "src/pages");
      break;
    default:
      roots.push("src/routes", "app", "src/app", "pages");
  }
  const seen = new Set<string>();
  for (const rel of roots) {
    const base = join(root, rel);
    if (!existsSync(base)) continue;
    await walk(base, depth, (absPath, entryName, isDir) => {
      if (!isDir) return;
      const routeLike =
        entryName === "page.tsx" ||
        entryName === "page.ts" ||
        entryName === "page.jsx" ||
        entryName === "page.js";
      if (routeLike) return;
      if (entryName.startsWith("_") || entryName.startsWith(".")) return;
      const relRoute = relative(base, absPath);
      if (!relRoute) return;
      seen.add("/" + relRoute.split(/[\\/]/).join("/"));
    });
    // Also detect direct `pages/*.tsx` files in Pages Router
    try {
      const children = await readdir(base, { withFileTypes: true });
      for (const child of children) {
        if (
          child.isFile() &&
          /\.(tsx?|jsx?|mdx?|svelte|vue)$/i.test(child.name)
        ) {
          const trimmed = child.name.replace(/\.[^.]+$/, "");
          if (trimmed === "index") {
            seen.add("/");
          } else if (!trimmed.startsWith("_")) {
            seen.add("/" + trimmed);
          }
        }
      }
    } catch {
      // ignore
    }
  }
  return Array.from(seen).sort().slice(0, 40);
}

async function walk(
  dir: string,
  depth: number,
  visit: (absPath: string, entryName: string, isDir: boolean) => void,
): Promise<void> {
  if (depth <= 0) return;
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const abs = join(dir, entry.name);
    visit(abs, entry.name, entry.isDirectory());
    if (entry.isDirectory()) {
      await walk(abs, depth - 1, visit);
    }
  }
}

function buildSuggestions(input: {
  framework: RepoAnalysis["framework"];
  styling: RepoAnalysis["styling"];
  componentLibrary: RepoAnalysis["componentLibrary"];
  language: RepoAnalysis["language"];
}): string[] {
  const out: string[] = [];
  if (input.framework.name === "none") {
    out.push(
      "Ingen frontend-framework oppdaget — genererer frittstående HTML med Tailwind CDN.",
    );
  } else {
    out.push(
      `Framework: ${input.framework.name}${
        input.framework.version ? " " + input.framework.version : ""
      }. Gjenbruk eksisterende layout-primitiver der mulig.`,
    );
  }
  if (input.styling.tailwind) {
    out.push(
      "Tailwind er tilgjengelig — bruk utility-klasser framfor inline CSS. Port til repoets Tailwind-build før produksjon.",
    );
    if (input.styling.cssVariables.length) {
      out.push(
        `Oppdaget ${input.styling.cssVariables.length} CSS-tokens (f.eks. ${input.styling.cssVariables
          .slice(0, 4)
          .join(", ")}). Bruk disse i stedet for raw hex-verdier.`,
      );
    }
  } else {
    out.push(
      "Tailwind ikke oppdaget — vurder å inkludere Tailwind CDN i preview-HTML.",
    );
  }
  if (input.componentLibrary.shadcn) {
    out.push(
      "shadcn/ui oppdaget — bruk deres klasse-oppskrifter for Button, Card, Dialog etc.",
    );
  }
  if (input.componentLibrary.radix) {
    out.push("Radix UI tilgjengelig for tilgjengelige primitiver.");
  }
  if (input.language.typescript) {
    out.push("TypeScript strict — adoptere bør bruke `tsx`-komponenter.");
  }
  return out;
}
