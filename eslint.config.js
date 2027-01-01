import js from '@eslint/js'
import boundaries from 'eslint-plugin-boundaries'
import vue from 'eslint-plugin-vue'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default [
  { ignores: ['dist/**', 'dist-sync-test/**', 'node_modules/**', 'docs/design/idle/**', 'modules/eidetic-pedantry-drive-prototype/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...vue.configs['flat/recommended'],
  {
    files: ['**/*.{js,ts,vue}'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
  },
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    files: ['src/**/*.{js,ts,vue}'],
    ignores: ['src/*'],
    plugins: { boundaries },
    settings: {
      'import/resolver': { typescript: {} },
      'boundaries/elements': [
        { type: 'core', pattern: 'src/core' },
        { type: 'infra', pattern: 'src/infra' },
        { type: 'shared', pattern: 'src/shared' },
        { type: 'module', pattern: 'src/modules/*', capture: ['name'] },
        { type: 'app', pattern: 'src/app' },
        { type: 'app', pattern: 'src/demo' },
      ],
      'boundaries/files': [
        { pattern: '**/src/modules/*/index.ts', category: 'module-public' },
      ],
    },
    rules: {
      'boundaries/no-unknown-files': 'error',
      'boundaries/no-unknown-dependencies': 'error',
      'boundaries/dependencies': ['error', {
        default: 'disallow',
        policies: [
          { from: { element: { type: 'core' } }, allow: { to: { element: { type: 'core' } } } },
          { from: { element: { type: 'infra' } }, allow: { to: { element: { type: ['core', 'infra'] } } } },
          { from: { element: { type: 'shared' } }, allow: { to: { element: { type: 'shared' } } } },
          { from: { element: { type: 'shared' } }, allow: { to: { element: { type: 'core' } }, dependency: { kind: 'type' } } },
          { from: { element: { type: 'module' } }, allow: { to: { element: { type: ['core', 'shared'] } } } },
          { from: { element: { type: 'module' } }, allow: { to: { element: { type: 'module' }, file: { categories: 'module-public' } } } },
          { from: { element: { type: 'app' } }, allow: { to: { element: { type: ['core', 'infra', 'shared', 'module', 'app'] } } } },
        ],
      }],
    },
  },
]