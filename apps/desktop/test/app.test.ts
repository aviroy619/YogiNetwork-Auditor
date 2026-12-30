import { mkdtemp, readdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AuditStore } from '../src/main/store.js';
import { compareAudits } from '../src/shared/compare.js';
import { buildIssues } from '../src/shared/issues.js';
import { csvCell, toCsv, toHtml, toMarkdown } from '../src/shared/reports.js';
import { normalizeUrl, parseSettings } from '../src/shared/settings.js';
import type { AuditSettings, Finding, SavedAudit } from '../src/shared/types.js';
import { plainError, runAudit } from '../src/worker/run.js';

const settings: AuditSettings = { url: 'https://shop.example/', scope: 'site', maxPages: 20, categories: ['technical-seo'], browser: false };

function finding(ruleId: string, page: string, extra: Partial<Finding> = {}): Finding {
  return {
    id: `${ruleId}:${page}`, ruleId, category: 'technical-seo', severity: 'medium', confidence: 1, classification: 'confirmed',
    title: ruleId, description: '', evidence: [{ type: 'reference', label: 'Page', value: page }],
    recommendation: 'Fix it. Manual fix only: this auditor never modifies the website.', location: page, ...extra,
  } as Finding;
}

function audit(id: string, day: number, findings: Finding[], urls = ['https://shop.example/', 'https://shop.example/a']): SavedAudit {
  const at = `2026-12-0${day}T10:00:00.000Z`;
  return {
    id: `00000000-0000-4000-8000-00000000000${id}`, version: 1, startedAt: at, finishedAt: at, settings, findings, passed: [], limitations: [], consistency: null,
    pages: urls.map((url) => ({ url, ok: true, statusCode: 200, ttfbMs: 50, error: null })),
  };
}

describe('settings', () => {
  it('accepts what people type', () => {
    expect(normalizeUrl(' Example.com ')).toBe('https://example.com/');
    expect(normalizeUrl('http://user:pw@example.com/a#top')).toBe('http://example.com/a');
  });
  it('explains what is wrong', () => {
    expect(() => normalizeUrl('')).toThrow('Enter a website address');
    expect(() => normalizeUrl('file:///c:/x')).toThrow('Only http and https');
    expect(() => normalizeUrl('hello')).toThrow('not a website address');
    expect(() => parseSettings({ ...settings, maxPages: 0 })).toThrow('between 1 and');
    expect(() => parseSettings({ ...settings, categories: ['nope'] })).toThrow('at least one area');
    expect(() => parseSettings({ ...settings, categories: ['accessibility'] })).toThrow('browser checks');
  });
});

describe('issues and reports', () => {
  it('groups findings, sorts by priority and cleans the fix text', () => {
    const issues = buildIssues(audit('1', 1, [
      finding('b.low', 'https://shop.example/', { severity: 'low' }),
      finding('a.high', 'https://shop.example/', { severity: 'critical' }),
      finding('b.low', 'https://shop.example/a', { severity: 'low' }),
    ]));
    expect(issues.map((issue) => [issue.ruleId, issue.level, issue.pages.length])).toEqual([['a.high', 'high', 1], ['b.low', 'low', 2]]);
    expect(issues[0]?.fix).toBe('Fix it.');
  });
  it('lists every page of a finding that covers several', () => {
    const issues = buildIssues(audit('1', 1, [finding('dup', 'https://shop.example/', {
      evidence: [{ type: 'reference', label: 'Pages', value: 'https://shop.example/, https://shop.example/a' }],
    })]));
    expect(issues[0]?.pages).toEqual(['https://shop.example/', 'https://shop.example/a']);
  });
  it('keeps website text from becoming code or formulas', () => {
    const risky = audit('1', 1, [finding('x', 'https://shop.example/', { title: '<img src=x onerror=alert(1)>' })]);
    expect(toHtml(risky)).not.toContain('<img');
    expect(toMarkdown(risky)).toContain('\\<img');
    expect(csvCell('=1+1')).toBe('"\'=1+1"');
    expect(csvCell('a "b"')).toBe('"a ""b"""');
    expect(toCsv(risky).split('\r\n')).toHaveLength(3);
  });
});

describe('comparison and history', () => {
  it('ignores pages that only one audit reached', () => {
    const before = audit('1', 1, [finding('old', 'https://shop.example/'), finding('gone', 'https://shop.example/b')], ['https://shop.example/', 'https://shop.example/b']);
    const after = audit('2', 2, [finding('new', 'https://shop.example/'), finding('extra', 'https://shop.example/a')]);
    expect(compareAudits(after, before)).toMatchObject({ fixed: 1, added: 1 });
  });
  it('saves, compares, survives a damaged file and deletes', async () => {
    const folder = await mkdtemp(path.join(tmpdir(), 'yogi-'));
    await writeFile(path.join(folder, '00000000-0000-4000-8000-000000000009.json'), '{broken');
    const store = new AuditStore(folder);
    const [first, second] = [audit('1', 1, [finding('old', 'https://shop.example/')]), audit('2', 2, [])];
    await store.save(first);
    await store.save(second);
    expect((await new AuditStore(folder).list()).map((item) => item.id)).toEqual([second.id, first.id]);
    expect((await store.view(second.id))?.comparison).toMatchObject({ previousId: first.id, fixed: 1, added: 0 });
    expect(await store.view('../../secret')).toBeNull();
    await expect(store.remove('../../secret')).rejects.toThrow('Unknown audit');
    await store.remove(first.id);
    expect(await store.list()).toHaveLength(1);
    expect(await readdir(folder)).toHaveLength(2);
  });
});

describe('audit worker', () => {
  const site: Record<string, string> = {
    '/': '<html lang="en"><head><title>Shop</title></head><body><h1>Shop</h1><a href="/gone">Gone</a></body></html>',
  };
  const transport = {
    request: async ({ url }: { url: string }) => {
      const body = site[new URL(url).pathname];
      return { url, statusCode: body === undefined ? 404 : 200, headers: { 'content-type': 'text/html' }, body: new TextEncoder().encode(body ?? 'x'), ttfbMs: 5 };
    },
  };
  it('reports the broken page, but not the error page’s own title', async () => {
    const seen: string[] = [];
    const outcome = await runAudit(settings, { signal: new AbortController().signal, onProgress: (p) => seen.push(p.phase), transport, dnsLookup: async () => ['93.184.216.34'] });
    const onGone = outcome.findings.filter((item) => item.location?.endsWith('/gone')).map((item) => item.ruleId);
    expect(onGone).toContain('technical-seo.http-4xx');
    expect(onGone).not.toContain('technical-seo.missing-title');
    expect(outcome.pages.map((page) => page.ok)).toEqual([true, false]);
    expect(outcome.limitations.join()).not.toContain('--browser');
    expect(seen).toContain('reading');
  });
  it('turns technical errors into plain words', () => {
    expect(plainError('getaddrinfo ENOTFOUND x.example')).toContain('could not be found');
    expect(plainError('Crawl failed: first page status error: http-403')).toContain('turning automated tools away');
    expect(plainError('request timed out')).toContain('too long');
  });
});
