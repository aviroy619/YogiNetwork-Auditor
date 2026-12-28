import { describe, expect, it } from 'vitest';
import type { Finding } from '@yoginetwork/contracts';
import { isManualReview } from '../src/report/classify.js';

function finding(metadata?: Record<string, unknown>): Finding {
  return {
    id: 'x',
    ruleId: 'accessibility.insufficient-contrast',
    category: 'accessibility',
    severity: 'medium',
    confidence: 'high',
    classification: 'heuristic',
    title: 'Insufficient text contrast',
    description: 'd',
    evidence: [],
    ...(metadata !== undefined ? { metadata } : {}),
  };
}

describe('isManualReview', () => {
  it('is true only for axe items marked manual-review', () => {
    expect(isManualReview(finding({ accessibilityState: 'manual-review' }))).toBe(true);
    expect(isManualReview(finding({ accessibilityState: 'confirmed' }))).toBe(false);
    expect(isManualReview(finding())).toBe(false);
  });
});
