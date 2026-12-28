// Minimal lint: catches unused and undefined names only. No formatting rules.
import globals from 'globals';

export default [
  {
    ignores: ['dist/**', 'node_modules/**', '.claude/**', '.impeccable/**', 'work/**', 'output/**', 'shots/**'],
  },
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', ignoreRestSiblings: true }],
    },
  },
];
