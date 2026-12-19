import { defineConfig } from 'oxfmt'

export default defineConfig({
  semi: false,
  singleQuote: true,
  printWidth: 100,
  ignorePatterns: ['**/dist/**', '**/routeTree.gen.ts'],
})
