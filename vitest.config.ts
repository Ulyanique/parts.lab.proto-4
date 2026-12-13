import { defineConfig, mergeConfig } from "vitest/config";
import viteConfig from "./vite.config";

// Reference snapshots in ignored out/ are not this project's conformance evidence.
export default mergeConfig(viteConfig, defineConfig({
  test: { include: ["src/**/*.test.{ts,tsx}"] },
}));
