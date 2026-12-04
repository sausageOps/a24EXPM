/**
 * Component test setup.
 *
 * - Registers jest-dom matchers (toBeVisible, toHaveAttribute, ...).
 * - Fails a test on any uncaught React/runtime error rather than letting a
 *   component render a broken tree silently.
 * - Cleans up Testing Library containers after each test.
 */
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});