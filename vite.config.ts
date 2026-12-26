import { defineConfig } from 'vite-plus'
import { codeRules } from './lint.shared.ts'

export default defineConfig({
  fmt: {
    printWidth: 240,
    semi: false,
    singleQuote: true,
    ignorePatterns: ['package.json', '.canon-shared/**', 'pnpm-lock.yaml', 'results.json', 'runs/**', 'src/register/**'],
  },
  lint: {
    plugins: ['typescript', 'unicorn', 'oxc', 'import', 'promise'],
    options: { typeAware: true },
    categories: { perf: 'error' },
    rules: {
      ...codeRules,
    },
    overrides: [
      // results.json holds a hash of these folders, so any change to them asks for the whole benchmark again. Take these out before the next full run, and fix what they hide.
      {
        files: ['src/**', 'workload/**'],
        rules: {
          'typescript/consistent-type-assertions': 'off',
          'typescript/no-unsafe-return': 'off',
          'typescript/no-unsafe-call': 'off',
          'typescript/no-misused-spread': 'off',
          'no-template-curly-in-string': 'off',
          'import/no-named-as-default-member': 'off',
        },
      },
    ],
  },
  test: { include: ['src/**/*.test.ts'] },
})
