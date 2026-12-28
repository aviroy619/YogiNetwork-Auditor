import type { AxeResultsEvidence } from '@yoginetwork/rules-accessibility';

/**
 * Always attached to axe output. Automated axe-core checks cover only part of WCAG,
 * so a clean run must never be reported as WCAG conformance.
 */
export const AXE_DISCLAIMER =
  'Automated axe-core checks cover only a subset of WCAG success criteria. Passing results and an empty violations list do not establish WCAG conformance; incomplete and inapplicable items need manual review.';

export interface AxeCollectionOptions {
  /** Optional axe tag filter, e.g. ["wcag2a", "wcag2aa", "wcag21aa"]. Empty = axe defaults. */
  tags?: readonly string[];
  /** Keep axe html snippets (truncated). Default true. */
  includeHtml?: boolean;
  /** Cap for results kept per bucket. Default 200. */
  maxResultsPerBucket?: number;
  /** Cap for element nodes kept per rule result. Default 50. */
  maxNodesPerResult?: number;
  /** Timeout for the in-page axe run in ms. Default 30000. Used by the Node runner. */
  timeoutMs?: number;
}

export interface AxeCollectionCounts {
  violations: number;
  passes: number;
  incomplete: number;
  inapplicable: number;
  /** Results dropped by the per-bucket cap. */
  truncatedResults: number;
  /** Element nodes dropped by the per-result cap. */
  truncatedNodes: number;
}

export interface AxeCollectionResult {
  status: 'completed' | 'failed';
  error?: string;
  /** Normalized buckets; null when the run failed. */
  results: AxeResultsEvidence | null;
  counts: AxeCollectionCounts;
  /** Unique WCAG tags (e.g. "wcag2aa", "wcag143") across violations. */
  violationWcagTags: readonly string[];
  disclaimer: string;
}

export const EMPTY_AXE_COUNTS: AxeCollectionCounts = {
  violations: 0,
  passes: 0,
  incomplete: 0,
  inapplicable: 0,
  truncatedResults: 0,
  truncatedNodes: 0,
};
