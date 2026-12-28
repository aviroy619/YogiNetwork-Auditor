import { describe, expect, it } from 'vitest';
import type { Finding } from '@yoginetwork/contracts';
import { groupFindings, severityTotals } from '../src/report/group.js';

const base: Finding = {
  id: 'one', ruleId: 'accessibility.image-alt', category: 'accessibility', severity: 'high',
  confidence: 'high', classification: 'confirmed', title: 'Missing alt', description: 'Image lacks alt',
  evidence: [{ type: 'html', selector: 'img.one' }],
};

describe('finding groups', () => {
  it('groups repeated rules and counts confirmed severity separately from manual review', () => {
    const findings: Finding[] = [
      base,
      { ...base, id: 'two', evidence: [{ type: 'html', selector: 'img.two' }] },
      { ...base, id: 'three', metadata: { accessibilityState: 'manual-review' } },
      { ...base, id: 'four', classification: 'heuristic' },
    ];
    expect(groupFindings(findings).map((group) => group.affectedElements)).toEqual([2, 1, 1]);
    expect(severityTotals(findings).high).toBe(2);
  });
});
