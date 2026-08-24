import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

/**
 * Tests read the root .env when present so the database-backed integration
 * suite can run locally; it self-skips when DATABASE_URL is missing.
 */
export default defineConfig(({ mode }) => ({
  test: {
    include: ["tests/**/*.test.ts"],
    env: loadEnv(mode, process.cwd(), ""),
    hookTimeout: 30_000,
    testTimeout: 60_000,
  },
}));
