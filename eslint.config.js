import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import { importX } from 'eslint-plugin-import-x';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/coverage/**',
      'pnpm-lock.yaml',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: { 'import-x': importX },
    rules: {
      'import-x/first': 'error',
      'import-x/no-duplicates': 'error',
      'import-x/newline-after-import': 'error',
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  // Config and tooling files (Node)
  {
    files: ['*.config.{js,ts}', '*/*.config.{js,ts}'],
    languageOptions: { globals: globals.node },
  },
  // Frontend: React + browser
  {
    files: ['client/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-refresh': reactRefresh },
    extends: [reactHooks.configs.flat.recommended],
    rules: {
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },
  // Backend: Node
  {
    files: ['server/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  // Tests: Vitest globals
  {
    files: ['**/*.test.{ts,tsx}', 'client/src/tests/**'],
    languageOptions: { globals: { ...globals.vitest } },
    // Test helpers mix components and functions; fast refresh does not apply to tests.
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  prettier,
);
