import { describe, expect, it } from 'vitest';
import type { AuditRule } from '@yoginetwork/contracts';
import {
  invalidClickToCallRule,
  invalidWhatsappLinkRule,
  type LocalSeoPage,
} from '../src/index.js';
import { findingsFor, makeData, makePage } from './fixtures.js';

const evaluate = (rule: AuditRule, pages: readonly LocalSeoPage[]) =>
  findingsFor(rule, makeData({ pages }));

const withLinks = (rule: AuditRule, ...hrefs: string[]) =>
  evaluate(rule, [makePage({ links: hrefs.map((href) => ({ href, text: href })) })]);

describe('local-seo.invalid-click-to-call', () => {
  it('reports an empty tel link', async () => {
    const findings = await withLinks(invalidClickToCallRule, 'tel:');
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('reports a tel link without a usable number', async () => {
    const findings = await withLinks(invalidClickToCallRule, 'tel:call-us', 'tel:+1 (415) 555-0100');
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === 'tel:call-us')).toBe(true);
  });

  it('passes valid national and international tel links', async () => {
    expect(await withLinks(invalidClickToCallRule, 'tel:+14155550100', 'tel:4155550100')).toEqual([]);
  });

  it('ignores non tel links and pages without collected links', async () => {
    expect(await withLinks(invalidClickToCallRule, 'https://wa.me/14155550100')).toEqual([]);
    expect(await evaluate(invalidClickToCallRule, [makePage({ links: undefined })])).toEqual([]);
  });
});

describe('local-seo.invalid-whatsapp-link', () => {
  it('reports a wa.me link with a too short number', async () => {
    const findings = await withLinks(invalidWhatsappLinkRule, 'https://wa.me/12345');
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === 'https://wa.me/12345')).toBe(true);
  });

  it('reports an api.whatsapp.com link without phone parameter', async () => {
    const findings = await withLinks(invalidWhatsappLinkRule, 'https://api.whatsapp.com/send?text=hi');
    expect(findings).toHaveLength(1);
  });

  it('passes valid wa.me, whatsapp: and api links', async () => {
    expect(await withLinks(
      invalidWhatsappLinkRule,
      'https://wa.me/14155550100',
      'whatsapp://send?phone=14155550100',
      'https://api.whatsapp.com/send?phone=14155550100',
    )).toEqual([]);
  });

  it('ignores unrelated links', async () => {
    expect(await withLinks(invalidWhatsappLinkRule, 'tel:+14155550100', 'https://example.com/chat')).toEqual([]);
  });
});
