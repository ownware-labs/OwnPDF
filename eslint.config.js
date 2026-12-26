import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * Four layers. Logic and UI are pure: they compute. The connectors and the UI connector are wiring: they carry.
 * A pure layer never imports a wiring layer and never reaches the browser, the clock or a random source.
 */
const LOGIC = ['src/core/**', 'src/i18n/**', 'src/tools/*/tool.ts', 'src/tools/*/words.ts'];
const UI = ['src/shell/**', 'src/tools/registry.ts', 'src/tools/workflows.tsx', 'src/tools/*/{Icon,Panel}.tsx', 'src/tools/*/index.ts'];
const CONNECTOR = ['src/engines/**', 'src/storage/**'];
const TESTS = ['**/*.test.ts'];

const ban = (message, ...group) => ({ group, message });
const wiring = ban('A pure layer never imports a wiring layer.', '**/engines/**', '**/storage/**', '**/shell-connect/**');
const screen = ban('Logic does not know the screen.', 'react', 'react-dom', 'react/*', '**/shell/**');
const libraries = ban('A pure layer does not use the PDF libraries.', '@cantoo/*', '@embedpdf/*', '@neslinesli93/*', 'pdfjs-dist', 'pdfjs-dist/*', 'utif2', 'fflate', 'node-forge', 'node-forge/*');
const upward = ban('A connector does not know the screen.', '**/shell/**', '**/shell-connect/**', '**/tools/**', 'react', 'react-dom');

const pure = (files, ...patterns) => ({
  files, ignores: TESTS,
  rules: {
    'no-restricted-imports': ['error', { patterns }],
    'no-restricted-globals': ['error', ...['window', 'document', 'navigator', 'location', 'history', 'localStorage', 'sessionStorage', 'indexedDB', 'caches', 'fetch', 'XMLHttpRequest', 'WebSocket',
      'Worker', 'self', 'globalThis', 'console', 'crypto', 'performance', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'process', 'Date'].map((name) => ({ name, message: 'This belongs in a wiring layer.' }))],
    'no-restricted-properties': ['error', { object: 'Math', property: 'random', message: 'Randomness arrives as an argument.' }],
  },
});

export default tseslint.config(
  { ignores: ['dist/', 'dist-android/', 'android/', 'release/', 'public/', 'node_modules/', '.spike/', '.cache/', 'licenses/', 'docs/', 'test-results/', 'playwright-report/', 'build/sw.template.js', 'build/office.worker.js'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  { files: ['src/**/*.{ts,tsx}'], plugins: { 'react-hooks': reactHooks }, rules: { ...reactHooks.configs.recommended.rules, 'max-lines': ['error', 400] } },
  { rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }], '@typescript-eslint/no-non-null-assertion': 'off', 'no-undef': 'off' } },
  pure(LOGIC, wiring, screen, libraries),
  pure(UI, wiring, libraries),
  { files: CONNECTOR, rules: { 'no-restricted-imports': ['error', { patterns: [upward] }] } },
  { files: ['tests/fixtures/*.cjs'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
  // Playwright passes a function called "use" to each fixture. It is not a React hook.
  { files: ['tests/**'], rules: { 'react-hooks/rules-of-hooks': 'off' } },
);
