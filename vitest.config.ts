import path from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Unit + component test configuration.
 *
 * Deliberately independent of vite.config.ts: the production config loads the
 * route-status plugin, Tailwind and vite-plugin-singlefile, none of which belong
 * in a test runner. The `@` alias is kept identical to the application's.
 *
 * Two projects:
 *   unit       pure logic — no DOM, node environment
 *   components real React components rendered with Testing Library in jsdom
 *   http       real HTTP against a spawned server.mjs + the real dist/ build
 *   build      shape of the real dist/ output (requires `npm run build`)
 */
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          include: ['tests/unit/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'components',
          environment: 'jsdom',
          include: ['tests/components/**/*.test.tsx'],
          setupFiles: ['tests/setup/jest-dom.ts'],
          css: false,
        },
      },
      {
        extends: true,
        test: {
          name: 'http',
          environment: 'node',
          include: ['tests/http/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 30_000,
        },
      },
      {
        extends: true,
        test: {
          name: 'build',
          environment: 'node',
          include: ['tests/build/**/*.test.ts'],
        },
      },
    ],
    reporters: process.env.CI ? ['default', 'junit'] : ['default'],
    outputFile: process.env.CI
      ? {
          junit: 'test-results/vitest/junit.xml',
        }
      : undefined,
    // JUnit/JSON output is produced in CI (see outputFile above) so failures
    // can be uploaded as workflow artifacts with the route/component name,
    // expected value and actual value attached.
    restoreMocks: true,
  },
});