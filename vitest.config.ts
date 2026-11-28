import { defineConfig } from "vitest/config";

// Tests sit beside the code they test; recorded provider responses live in
// tests/fixtures/. No test touches the network.
export default defineConfig({
  test: {
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts", "workers/**/*.test.ts"],
  },
});
