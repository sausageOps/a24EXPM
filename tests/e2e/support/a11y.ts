/**
 * Automated accessibility scanning (axe-core) with an explicit, reviewed list
 * of known findings.
 *
 * Policy — the scan is a ratchet, never a rubber stamp:
 *   • Every WCAG 2.0/2.1/2.2 A and AA rule plus axe best-practices is run.
 *   • A violation that is not listed in KNOWN_FINDINGS fails the test.
 *   • A listed finding that no longer occurs ALSO fails the test, so the list
 *     can only shrink and can never hide a fixed-then-regressed problem.
 *   • Nothing is disabled or excluded from the scan.
 * KNOWN_FINDINGS is now empty: the defects Phase 4 recorded here (credit name
 * mismatch, 404 logo name, transient SplitText `aria-label`) were fixed in
 * Phase 7 and converted into positive regression tests. The ratchet stays in
 * place so a new or returning violation still fails the suite.
 */
import fs from 'node:fs';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

export type ScanState =
  | 'films'
  | 'television'
  | 'production'
  | 'not-found'
  | 'films-dropdown-open'
  | 'production-trailer-open';

export interface Finding {
  rule: string;
  impact: string;
  /** Number of affected elements. */
  nodes: number;
  /** First affected elements, for the failure message. */
  targets: string[];
  help: string;
}

/** rule id → why it is accepted for now. Keyed by scan state. */
export const KNOWN_FINDINGS: Record<ScanState, Record<string, string>> = {
  // The galleries are scanned once their text has finished animating in.
  // SplitText now uses `aria: "none"`, so no transient `aria-label` appears
  // on paragraph elements; the dedicated regression test records the whole
  // animation to prove it.
  films: {},
  television: {},
  // The credit link now takes its accessible name from its visible lines.
  production: {},
  // The logo has a static aria-label in Navbar.tsx on every route.
  'not-found': {},
  'films-dropdown-open': {},
  'production-trailer-open': {},
};

export const AXE_TAGS = [
  'wcag2a',
  'wcag2aa',
  'wcag21a',
  'wcag21aa',
  'wcag22aa',
  'best-practice',
];

/** Where the raw findings of the last run are written, one JSON file per state. */
export const FINDINGS_DIR = path.resolve('test-results', 'a11y-findings');

export async function scan(page: Page, state: ScanState): Promise<Finding[]> {
  const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
  const findings = results.violations
    .map((violation) => ({
      rule: violation.id,
      impact: violation.impact ?? 'unknown',
      nodes: violation.nodes.length,
      targets: violation.nodes.slice(0, 4).map((node) => node.target.join(' ')),
      help: violation.help,
    }))
    .sort((a, b) => a.rule.localeCompare(b.rule));
  // Keep the evidence: the full list is useful when reviewing a failure or
  // updating docs/TESTING_AUDIT.md, whether or not the test passes.
  fs.mkdirSync(FINDINGS_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(FINDINGS_DIR, `${state}.json`),
    JSON.stringify({ url: page.url(), rulesPassed: results.passes.length, findings }, null, 2)
  );
  return findings;
}

export interface Comparison {
  /** Violations found that are not documented. */
  unexpected: Finding[];
  /** Documented findings that did not occur (list must be updated). */
  resolved: string[];
}

export function compareWithKnown(state: ScanState, findings: Finding[]): Comparison {
  const known = KNOWN_FINDINGS[state];
  const found = new Set(findings.map((finding) => finding.rule));
  return {
    unexpected: findings.filter((finding) => !(finding.rule in known)),
    resolved: Object.keys(known).filter((rule) => !found.has(rule)),
  };
}
