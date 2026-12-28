import { defineConfig } from 'vite-plus'
import { codeRules } from './lint.shared.ts'

export default defineConfig({
  fmt: {
    printWidth: 240,
    semi: false,
    singleQuote: true,
    ignorePatterns: ['package.json', '.canon-shared/**', 'pnpm-lock.yaml', 'results.json', 'runs/**'],
  },
  lint: {
    plugins: ['typescript', 'unicorn', 'oxc', 'import', 'promise'],
    options: { typeAware: true },
    categories: { perf: 'error' },
    rules: {
      ...codeRules,
    },
    overrides: [
      // Copied into a project where crush and crush-fuzz are installed, so their types are unknown here.
      { files: ['src/strategies/crush-fuzz.config.ts'], rules: { 'typescript/no-unsafe-call': 'off', 'typescript/no-unsafe-return': 'off' } },
    ],
  },
  test: {
    include: ['src/**/*.test.ts'],
    coverage: { provider: 'istanbul', include: ['src/**/*.ts'], reporter: ['text-summary', 'lcov'] },
  },
})
