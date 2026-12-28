import type { Finding } from '@yoginetwork/contracts';

/**
 * True when axe-core reported the item as "incomplete": a person must check it, so it is not a
 * confirmed violation. Read from the accessibility metadata the rules attach to each finding.
 */
export function isManualReview(finding: Finding): boolean {
  return finding.metadata?.['accessibilityState'] === 'manual-review';
}
