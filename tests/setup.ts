import { afterAll } from "bun:test";
import { shutdownBrowser } from "../lib/playwright.ts";

afterAll(async () => {
  await shutdownBrowser();
});
