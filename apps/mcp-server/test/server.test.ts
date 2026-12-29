import { describe, expect, it } from 'vitest';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import type { AuditResult, AuditOptions } from '@yoginetwork/auditor';
import { createServer } from '../src/server.js';

function textOf(result: { content?: unknown }): string {
  const first = Array.isArray(result.content) ? (result.content[0] as { type?: string; text?: string } | undefined) : undefined;
  if (first?.type !== 'text' || typeof first.text !== 'string') throw new Error('Expected text content.');
  return first.text;
}

function fakeAudit(url: string, options?: AuditOptions): Promise<AuditResult> {
  const findings = Array.from({ length: 12 }, (_, index) => ({ id: String(index), ruleId: `rule-${index}`, category: 'technical-seo' as const, severity: index === 0 ? 'high' : 'low', confidence: 'high' as const, classification: 'confirmed' as const, title: `Finding ${index}`, description: 'Website text', evidence: [{ type: 'text' as const, label: 'Detail', value: 'x'.repeat(600) }], location: url }));
  return Promise.resolve({ report: { target: { url }, findings, summary: { totalFindings: findings.length, bySeverity: { high: 1, low: 11 }, rulesExecuted: 1, rulesSkipped: 0 }, results: [] }, limitations: [], pagesAudited: options?.site ? options.maxPages ?? 25 : 1 });
}

async function connected(audit = fakeAudit) {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '0.1.0' });
  await Promise.all([client.connect(clientTransport), createServer({ audit }).connect(serverTransport)]);
  return client;
}

describe('MCP auditor server', () => {
  it('lists the three read-only tools', async () => {
    const client = await connected();
    const result = await client.listTools();
    expect(result.tools.map((tool) => tool.name)).toEqual(['audit_page', 'audit_site', 'get_findings']);
    expect(result.tools.every((tool) => tool.annotations?.readOnlyHint === true)).toBe(true);
  });

  it('passes site options and limits output findings', async () => {
    let received: AuditOptions | undefined;
    const client = await connected(async (url, options) => { received = options; return fakeAudit(url, options); });
    const result = await client.callTool({ name: 'audit_site', arguments: { url: 'https://example.test', maxPages: 7 } });
    expect(received).toMatchObject({ site: true, maxPages: 7 });
    const text = textOf(result);
    expect(text).toContain('auditId');
    expect(JSON.parse(text).findings).toHaveLength(10);
  });

  it('passes site false for page audits', async () => {
    let received: AuditOptions | undefined;
    const client = await connected(async (url, options) => { received = options; return fakeAudit(url, options); });
    await client.callTool({ name: 'audit_page', arguments: { url: 'https://example.test' } });
    expect(received).toMatchObject({ site: false, browser: false });
  });

  it('filters and paginates stored findings', async () => {
    const client = await connected();
    const audit = await client.callTool({ name: 'audit_page', arguments: { url: 'https://example.test' } });
    const id = JSON.parse(textOf(audit)).auditId;
    const result = await client.callTool({ name: 'get_findings', arguments: { auditId: id, severity: 'high', offset: 0, limit: 1 } });
    expect(JSON.parse(textOf(result))).toMatchObject({ total: 1, offset: 0, limit: 1 });
  });

  it('returns protocol errors without crashing', async () => {
    const client = await connected(async () => { throw new Error('audit failed'); });
    const bad = await client.callTool({ name: 'audit_page', arguments: { url: 'ftp://example.test' } });
    expect(bad.isError).toBe(true);
    const unknown = await client.callTool({ name: 'get_findings', arguments: { auditId: 'missing' } });
    expect(unknown.isError).toBe(true);
  });

  it('keeps only the ten newest audits', async () => {
    const client = await connected();
    const ids: string[] = [];
    for (let index = 0; index < 11; index += 1) {
      const result = await client.callTool({ name: 'audit_page', arguments: { url: `https://example.test/${index}` } });
      ids.push(JSON.parse(textOf(result)).auditId);
    }
    const oldest = await client.callTool({ name: 'get_findings', arguments: { auditId: ids[0] } });
    const newest = await client.callTool({ name: 'get_findings', arguments: { auditId: ids[10] } });
    expect(oldest.isError).toBe(true);
    expect(newest.isError).not.toBe(true);
  });
});
