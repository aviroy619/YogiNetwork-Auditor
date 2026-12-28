import { describe, expect, it } from 'vitest';
import type { AuditReport, Finding, RuleExecutionResult } from '@yoginetwork/contracts';
import {
  JSON_REPORT_SCHEMA,
  JSON_REPORT_VERSION,
  escapeInline,
  renderJsonReport,
  renderMarkdownReport,
} from '../src/index.js';

function finding(overrides: Partial<Finding> & Pick<Finding, 'id' | 'title' | 'category' | 'severity'>): Finding {
  return {
    ruleId: 'test.rule',
    confidence: 'high',
    classification: 'confirmed',
    description: 'Description text.',
    evidence: [],
    ...overrides,
  };
}

function report(findings: Finding[], results: RuleExecutionResult[] = []): AuditReport {
  return {
    target: { url: 'https://example.test/contact' },
    startedAt: '2026-01-01T00:00:00.000Z',
    finishedAt: '2026-01-01T00:00:01.000Z',
    durationMs: 1000,
    findings,
    results,
    summary: {
      totalFindings: findings.length,
      bySeverity: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
      byCategory: {},
      rulesRegistered: 3,
      rulesExecuted: 2,
      rulesErrored: results.length,
      rulesSkipped: 0,
    },
  };
}

describe('escapeInline', () => {
  it('escapes Markdown control characters and flattens line breaks', () => {
    expect(escapeInline('[link](x) *bold* `code`\nnext')).toBe('\\[link\\](x) \\*bold\\* \\`code\\` next');
  });
});

describe('renderMarkdownReport', () => {
  it('renders the summary counts, the disclaimer and the target', () => {
    const markdown = renderMarkdownReport(
      report([finding({ id: 'a', title: 'Missing alt', category: 'accessibility', severity: 'high' })]),
    );
    expect(markdown).toContain('# Audit report: https://example.test/contact');
    expect(markdown).toContain('| high | 1 |');
    expect(markdown).toContain('Total findings: 1.');
    expect(markdown).toContain('does not modify the audited website');
  });

  it('groups findings by category in contract order and sorts by severity inside a category', () => {
    const markdown = renderMarkdownReport(
      report([
        finding({ id: 'p', title: 'Slow page', category: 'performance', severity: 'low' }),
        finding({ id: 'b', title: 'Low a11y', category: 'accessibility', severity: 'low' }),
        finding({ id: 'c', title: 'Critical a11y', category: 'accessibility', severity: 'critical' }),
      ]),
    );
    const perf = markdown.indexOf('## Performance');
    const a11y = markdown.indexOf('## Accessibility');
    const local = markdown.indexOf('## Local SEO and Business Information');
    expect(local).toBeGreaterThan(-1);
    expect(perf).toBeLessThan(a11y);
    const critical = markdown.indexOf('Critical a11y');
    const low = markdown.indexOf('Low a11y');
    expect(critical).toBeLessThan(low);
    // Numbering follows category order: Performance first, then Accessibility by severity.
    expect(markdown).toContain('### 1. Slow page [LOW]');
    expect(markdown).toContain('### 2. Critical a11y [CRITICAL]');
    expect(markdown).toContain('### 3. Low a11y [LOW]');
  });

  it('shows "No findings." for categories without findings', () => {
    const markdown = renderMarkdownReport(report([]));
    expect(markdown).toContain('## Technical SEO\n\nNo findings.');
  });

  it('escapes user-derived title and evidence so they cannot inject structure', () => {
    const markdown = renderMarkdownReport(
      report([
        finding({
          id: 'x',
          title: '# Injected *heading*',
          category: 'technical-seo',
          severity: 'medium',
          evidence: [{ type: 'text', label: 'Title', value: '<script>alert(1)</script>' }],
        }),
      ]),
    );
    expect(markdown).toContain('### 1. # Injected \\*heading\\* [MEDIUM]');
    expect(markdown).toContain('\\<script\\>alert(1)\\</script\\>');
    expect(markdown).not.toContain('<script>');
  });

  it('lists rule errors with their messages', () => {
    const markdown = renderMarkdownReport(
      report([], [
        {
          ruleId: 'broken.rule',
          ruleTitle: 'Broken',
          category: 'performance',
          status: 'error',
          findings: [],
          durationMs: 1,
          error: { message: 'boom' },
        },
      ]),
    );
    expect(markdown).toContain('## Rule errors');
    expect(markdown).toContain('- broken.rule: boom');
  });

  it('omits the rule errors section when nothing failed', () => {
    expect(renderMarkdownReport(report([]))).not.toContain('## Rule errors');
  });
});

describe('renderJsonReport', () => {
  it('lists each finding once and leaves rule results without a copy of the findings', () => {
    const shared = finding({ id: 'a', title: 'T', category: 'accessibility', severity: 'high' });
    const source = report([shared], [
      {
        ruleId: 'test.rule',
        ruleTitle: 'Rule',
        category: 'accessibility',
        status: 'failed',
        findings: [shared],
        durationMs: 1,
      },
    ]);
    const parsed = JSON.parse(renderJsonReport(source)) as { report: AuditReport };
    expect(parsed.report.findings).toEqual([shared]);
    expect(parsed.report.results[0]?.findings).toEqual([]);
    expect(parsed.report.results[0]?.status).toBe('failed');
    expect(source.results[0]?.findings).toEqual([shared]);
  });

  it('wraps the report in a versioned envelope and round-trips the data', () => {
    const source = report([finding({ id: 'a', title: 'T', category: 'conversion', severity: 'info' })]);
    const parsed = JSON.parse(renderJsonReport(source)) as { schema: string; version: number; report: AuditReport };
    expect(parsed.schema).toBe(JSON_REPORT_SCHEMA);
    expect(parsed.version).toBe(JSON_REPORT_VERSION);
    expect(parsed.report).toEqual(source);
  });
});
