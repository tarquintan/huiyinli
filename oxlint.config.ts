import { defineConfig } from "oxlint";

export default defineConfig({
  categories: {
    correctness: "error",
  },

  rules: {
    "no-debugger": "error",
  },

  ignorePatterns: ["**/dist/**", "**/routeTree.gen.ts"],
});
