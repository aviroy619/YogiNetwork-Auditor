import { describe, expect, it } from 'vitest';
import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import {
  buildFindingId,
  compareFindings,
  createFinding,
  sortFindings,
  standardizeFindings,
} from '../src/index.js';

const rule: AuditRule = {
  id: 'technical-seo.missing-title',
  title: 'Missing title',
  description: 'Pages should have a title element.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  evaluate: () => [],
};

const input: FindingInput = {
  title: 'Title element missing',
  description: 'The page has no <title> element.',
  evidence: [{ type: 'html', label: 'head', value: '<head></head>' }],
  recommendation: 'Add a unique title element.',
};

describe('finding standardization', () => {
  it('fills id, rule id, category and default severity', () => {
    const finding = createFinding(rule, input, 0);

    expect(finding).toEqual({
      id: 'technical-seo.missing-title:1',
      ruleId: rule.id,
      category: 'technical-seo',
      severity: 'high',
      confidence: 'high',
      classification: 'confirmed',
      title: input.title,
      description: input.description,
      evidence: input.evidence,
      recommendation: input.recommendation,
    });
  });

  it('uses the explicit key, severity and classification overrides when provided', () => {
    const finding = createFinding(
      rule,
      { ...input, key: 'homepage', severity: 'critical', classification: 'heuristic' },
      4,
    );

    expect(finding.id).toBe('technical-seo.missing-title:homepage');
    expect(finding.severity).toBe('critical');
    expect(finding.classification).toBe('heuristic');
    expect(buildFindingId(rule, { ...input, key: 'x' }, 0)).toBe('technical-seo.missing-title:x');
  });

  it('copies evidence and metadata so rules cannot mutate the report afterwards', () => {
    const evidence = [{ type: 'text' as const, value: 'hello' }];
    const metadata = { selector: 'h1' };
    const finding = createFinding(rule, { ...input, evidence, metadata }, 0);

    evidence.push({ type: 'text', value: 'added later' });
    metadata.selector = 'h2';

    expect(finding.evidence).toHaveLength(1);
    expect(finding.metadata).toEqual({ selector: 'h1' });
  });

  it('rejects duplicate finding ids within a rule', () => {
    expect(() =>
      standardizeFindings(rule, [
        { ...input, key: 'same' },
        { ...input, key: 'same' },
      ]),
    ).toThrow(/duplicate finding id/);
  });

  it('sorts findings by severity, category, rule id and finding id', () => {
    const findings = [
      createFinding(rule, { ...input, key: 'c', severity: 'low' }, 0),
      createFinding(rule, { ...input, key: 'a', severity: 'critical' }, 1),
      createFinding(rule, { ...input, key: 'b', severity: 'low' }, 2),
      createFinding({ ...rule, id: 'accessibility.small-target', category: 'accessibility' }, input, 0),
    ];

    const sorted = sortFindings(findings);
    expect(sorted.map((finding) => finding.id)).toEqual([
      'technical-seo.missing-title:a',
      'accessibility.small-target:1',
      'technical-seo.missing-title:b',
      'technical-seo.missing-title:c',
    ]);
    expect(compareFindings(sorted[0]!, sorted[1]!)).toBeLessThan(0);
  });
});
