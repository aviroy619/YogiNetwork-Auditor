import { describe, expect, it } from 'vitest';
import type { AuditReport, Finding } from '@yoginetwork/contracts';
import {
  affectedTotal, buildIssueGroups, chipIsClean, detailRows, filterGroups, fixText, groupPassed, imageTiles, parseDurationMs,
  passedChecks, passedCount, tierCounts,
} from '../src/report/issue-groups.js';

function finding(overrides: Partial<Finding> & Pick<Finding, 'id' | 'ruleId'>): Finding {
  return {
    category: 'technical-seo', severity: 'medium', confidence: 'high', classification: 'confirmed',
    title: 'Title', description: 'Description', evidence: [], ...overrides,
  };
}
const image = (id: string, src: string): Finding => finding({
  id, ruleId: 'technical-seo.missing-image-alt', severity: 'low',
  evidence: [{ type: 'reference', label: 'Page', value: 'https://a.test/' }, { type: 'attribute', label: 'Image source', value: src }],
  recommendation: 'Add descriptive alt text. Manual fix only: this auditor never modifies the website.',
});

describe('issue groups', () => {
  it('groups by rule and counts unique images', () => {
    const groups = buildIssueGroups([image('1', 'https://a.test/x.jpg'), image('2', 'https://a.test/x.jpg'), image('3', 'https://a.test/y.png')]);
    expect(groups).toHaveLength(1);
    expect(groups[0]!.title).toBe('Images missing alt text');
    expect(groups[0]!.count).toBe(2);
    const tiles = imageTiles(groups[0]!)!;
    expect(tiles.find((tile) => tile.filename === 'x.jpg')!.count).toBe(2);
  });

  it('merges load metrics and duplicate tracking tags, taking the highest severity', () => {
    const groups = buildIssueGroups([
      finding({ id: 'a', ruleId: 'performance.poor-lcp', category: 'performance', severity: 'medium', evidence: [{ type: 'metric', label: 'LCP', value: '3,100 ms' }, { type: 'metric', label: 'Configured threshold', value: '2,500 ms' }] }),
      finding({ id: 'b', ruleId: 'performance.slow-fcp', category: 'performance', severity: 'high', evidence: [{ type: 'metric', label: 'FCP', value: '2,000 ms' }, { type: 'metric', label: 'Configured threshold', value: '1,800 ms' }] }),
      finding({ id: 'c', ruleId: 'tracking.duplicate-gtm', category: 'analytics' }),
      finding({ id: 'd', ruleId: 'tracking.duplicate-ga4', category: 'analytics' }),
    ]);
    const load = groups.find((group) => group.key === 'load-metrics')!;
    expect(load.title).toBe('Load metrics over limit');
    expect(load.tier).toBe('high');
    expect(load.count).toBe(2);
    expect(detailRows(load)).toEqual([
      { key: 'LCP', value: '3,100 ms', limit: '2,500 ms', fail: true },
      { key: 'FCP', value: '2,000 ms', limit: '1,800 ms', fail: true },
    ]);
    expect(groups.find((group) => group.key === 'duplicate-tracking')!.title).toBe('Duplicate tracking tags');
    expect(groups[0]!.key).toBe('load-metrics');
  });

  it('sorts High → Medium → Low then by count', () => {
    const groups = buildIssueGroups([
      finding({ id: '1', ruleId: 'r.low', severity: 'low' }),
      finding({ id: '2', ruleId: 'r.med-small', severity: 'medium' }),
      finding({ id: '3', ruleId: 'r.med-big', severity: 'medium', evidence: [{ type: 'html', selector: '#a' }, { type: 'html', selector: '#b' }] }),
      finding({ id: '4', ruleId: 'r.crit', severity: 'critical' }),
    ]);
    expect(groups.map((group) => group.ruleIds[0])).toEqual(['r.crit', 'r.med-big', 'r.med-small', 'r.low']);
    expect(tierCounts(groups)).toEqual({ high: 1, medium: 2, low: 1 });
  });

  it('sorts slow third-party resources slowest first', () => {
    const groups = buildIssueGroups([
      finding({ id: '1', ruleId: 'performance.slow-third-party', category: 'performance', evidence: [{ type: 'attribute', label: 'Resource', value: 'https://cdn.test/a.js' }, { type: 'metric', label: 'Duration', value: '900 ms' }] }),
      finding({ id: '2', ruleId: 'performance.slow-third-party', category: 'performance', evidence: [{ type: 'attribute', label: 'Resource', value: 'https://cdn.test/b.js' }, { type: 'metric', label: 'Duration', value: '1.4 s' }] }),
    ]);
    expect(detailRows(groups[0]!).map((row) => row.value)).toEqual(['1.4 s', '900 ms']);
  });

  it('names PII groups by what was found', () => {
    const pii = (emails: string): Finding => finding({ id: emails, ruleId: 'tracking.potential-pii', category: 'analytics', classification: 'heuristic', evidence: [{ type: 'metric', label: 'Email-like values', value: emails }, { type: 'metric', label: 'Phone-like values', value: '1' }] });
    expect(buildIssueGroups([pii('0')])[0]!.title).toBe('Phone number sent to tracking');
    expect(buildIssueGroups([pii('2')])[0]!.title).toBe('Personal data sent to tracking');
    expect(buildIssueGroups([pii('2')])[0]!.status).toBe('review');
  });

  it('strips the manual-fix sentence from the fix text', () => {
    expect(fixText(buildIssueGroups([image('1', 'https://a.test/x.jpg')])[0]!)).toBe('Add descriptive alt text.');
  });

  it('reads durations', () => {
    expect(parseDurationMs('1,234 ms')).toBe(1234);
    expect(parseDurationMs('1.5 s')).toBe(1500);
    expect(Number.isNaN(parseDurationMs('n/a'))).toBe(true);
  });

  it('counts passed checks as executed rules without findings', () => {
    const report = {
      findings: [finding({ id: '1', ruleId: 'r.a' })],
      results: [
        { ruleId: 'r.a', ruleTitle: 'A', category: 'technical-seo', status: 'failed', findings: [finding({ id: '1', ruleId: 'r.a' })], durationMs: 1 },
        { ruleId: 'r.b', ruleTitle: 'B', category: 'technical-seo', status: 'passed', findings: [], durationMs: 1 },
      ],
      summary: { rulesExecuted: 2 },
    } as unknown as AuditReport;
    expect(passedCount(report)).toBe(1);
    expect(passedChecks(report)).toEqual([{ ruleId: 'r.b', title: 'B', detail: 'No findings', section: 'seo' }]);
  });

  it('groups passed checks by section in order and caps the first view', () => {
    const result = (ruleId: string, category: string) => ({ ruleId, ruleTitle: ruleId, category, status: 'passed', findings: [], durationMs: 1 });
    const report = {
      findings: [],
      results: [result('t1', 'analytics'), result('l1', 'local-seo'), result('s1', 'technical-seo'), result('c1', 'conversion'), result('p1', 'performance'), result('a1', 'accessibility')],
      summary: { rulesExecuted: 6 },
    } as unknown as AuditReport;
    const checks = passedChecks(report);
    expect(checks.map((check) => check.section)).toEqual(['local', 'seo', 'seo', 'perf', 'a11y', 'tracking']);
    expect(groupPassed(checks, 5).map((section) => section.label)).toEqual(['Local SEO', 'SEO', 'Performance', 'Accessibility']);
    expect(groupPassed(checks).flatMap((section) => section.checks)).toHaveLength(6);
    expect(chipIsClean(report, 'local')).toBe(true);
  });

  it('counts contrast by elements needing review and schema by property per item', () => {
    const groups = buildIssueGroups([
      finding({ id: 'c', ruleId: 'accessibility.insufficient-contrast', category: 'accessibility', classification: 'heuristic', evidence: [{ type: 'metric', label: 'Elements needing review', value: '50' }] }),
      finding({ id: 'r1', ruleId: 'schema.missing-required-property', category: 'structured-data', evidence: [{ type: 'text', label: '@type', value: 'Product' }, { type: 'text', label: 'Required property', value: 'name' }] }),
      finding({ id: 'r2', ruleId: 'schema.missing-required-property', category: 'structured-data', evidence: [{ type: 'text', label: '@type', value: 'Product' }, { type: 'text', label: 'Required property', value: 'name' }] }),
      finding({ id: 'o1', ruleId: 'schema.missing-recommended-property', category: 'structured-data', evidence: [{ type: 'text', label: 'Missing optional properties', value: 'image, brand, sku' }] }),
    ]);
    expect(groups.find((group) => group.key === 'accessibility.insufficient-contrast')!.count).toBe(50);
    expect(groups.find((group) => group.key === 'schema.missing-required-property')!.count).toBe(2);
    expect(groups.find((group) => group.key === 'schema.missing-recommended-property')!.count).toBe(3);
    expect(affectedTotal(groups)).toBe(55);
  });

  it('filters by category chip and severity together', () => {
    const groups = buildIssueGroups([
      finding({ id: '1', ruleId: 'local-seo.x', category: 'local-seo', severity: 'high' }),
      finding({ id: '2', ruleId: 'technical-seo.y', category: 'technical-seo', severity: 'high' }),
      finding({ id: '3', ruleId: 'technical-seo.z', category: 'technical-seo', severity: 'low' }),
    ]);
    expect(filterGroups(groups, 'seo', 'all')).toHaveLength(2);
    expect(filterGroups(groups, 'seo', 'high').map((group) => group.key)).toEqual(['technical-seo.y']);
    expect(filterGroups(groups, 'local', 'low')).toEqual([]);
    expect(filterGroups(groups, 'all', 'high')).toHaveLength(2);
  });

  it('keeps script-only PII apart from data sent to tracking', () => {
    const groups = buildIssueGroups([
      finding({ id: 's', ruleId: 'tracking.potential-pii', category: 'analytics', severity: 'low', title: 'Phone number found in script near tracking code', metadata: { piiSource: 'script' } }),
    ]);
    expect(groups[0]!.key).toBe('tracking.pii-in-script');
    expect(groups[0]!.title).toBe('Phone number found in script near tracking code');
    expect(groups[0]!.tier).toBe('low');
  });
});
