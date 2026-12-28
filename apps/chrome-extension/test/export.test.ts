import { describe, expect, it } from 'vitest';
import type { AuditReport } from '@yoginetwork/contracts';
import { buildExportFiles } from '../src/report/export.js';

const REPORT: AuditReport = {
  target: { url: 'https://example.test/contact' },
  startedAt: '2026-01-01T10:20:30.000Z',
  finishedAt: '2026-01-01T10:20:31.000Z',
  durationMs: 1000,
  findings: [],
  results: [],
  summary: {
    totalFindings: 0,
    bySeverity: { critical: 0, high: 0, medium: 0, low: 0, info: 0 },
    byCategory: {},
    rulesRegistered: 0,
    rulesExecuted: 0,
    rulesErrored: 0,
    rulesSkipped: 0,
  },
};

describe('buildExportFiles', () => {
  it('names both files after the host and a filesystem-safe start time', () => {
    const files = buildExportFiles(REPORT);
    expect(files.json.filename).toBe('local-business-audit-example.test-2026-01-01T10-20-30-000Z.json');
    expect(files.markdown.filename).toBe('local-business-audit-example.test-2026-01-01T10-20-30-000Z.md');
    expect(files.json.mimeType).toBe('application/json');
    expect(files.markdown.mimeType).toBe('text/markdown');
  });

  it('produces a parseable JSON envelope and a Markdown report', () => {
    const files = buildExportFiles(REPORT);
    const parsed = JSON.parse(files.json.content) as { schema: string; report: AuditReport };
    expect(parsed.schema).toBe('yoginetwork.audit-report');
    expect(parsed.report.target.url).toBe('https://example.test/contact');
    expect(files.markdown.content).toContain('# Audit report: https://example.test/contact');
  });
});
