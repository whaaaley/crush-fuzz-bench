import { defineConfig } from 'vite-plus'

export default defineConfig({
  fmt: {
    printWidth: 240,
    semi: false,
    singleQuote: true,
    ignorePatterns: ['package.json', 'pnpm-lock.yaml', 'results.json', 'runs/**', 'src/register/**'],
  },
  lint: {
    plugins: ['typescript', 'unicorn', 'oxc'],
    categories: { perf: 'error' },
    rules: {
      curly: ['error', 'multi-line'],
      'typescript/explicit-function-return-type': 'error',
      'typescript/explicit-module-boundary-types': 'error',
      'typescript/no-explicit-any': 'error',
      'typescript/no-non-null-assertion': 'error',
    },
  },
  test: { include: ['src/**/*.test.ts'] },
})
