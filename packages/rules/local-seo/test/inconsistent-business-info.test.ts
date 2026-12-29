import { describe, expect, it } from 'vitest';
import type { AuditRule } from '@yoginetwork/contracts';
import {
  inconsistentBusinessNameRule,
  inconsistentBusinessPhoneRule,
  type LocalSeoData,
} from '../src/index.js';
import { makeData, makePage } from './fixtures.js';

const evaluate = (rule: AuditRule, data: LocalSeoData) =>
  rule.evaluate({ target: { url: data.pages[0]?.url ?? 'https://acme.example/' }, data: { localSeo: data }, options: {} });

const home = makePage({ url: 'https://acme.example/' });
const about = (overrides = {}) => makePage({ url: 'https://acme.example/about', isPrimary: false, ...overrides });

describe('local-seo.inconsistent-business-name', () => {
  it('reports the page that deviates', async () => {
    const findings = await evaluate(inconsistentBusinessNameRule, makeData({
      pages: [home, about(), about({ url: 'https://acme.example/x', businessName: 'Other Co' })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.key).toBe('https://acme.example/x');
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('ignores legal suffix and punctuation differences', async () => {
    const findings = await evaluate(inconsistentBusinessNameRule, makeData({
      pages: [home, about({ businessName: 'ACME Plumbing, Inc.' })],
    }));
    expect(findings).toEqual([]);
  });

  it('does not flag a single page', async () => {
    expect(await evaluate(inconsistentBusinessNameRule, makeData({ pages: [home] }))).toEqual([]);
  });
});

describe('local-seo.inconsistent-business-phone', () => {
  it('treats differently formatted equal numbers as consistent', async () => {
    const findings = await evaluate(inconsistentBusinessPhoneRule, makeData({
      pages: [home, about({ phones: ['+1 (415) 555-0100'] })],
    }));
    expect(findings).toEqual([]);
  });

  it('deduplicates differently formatted copies of the same number', async () => {
    const findings = await evaluate(inconsistentBusinessPhoneRule, makeData({
      pages: [
        makePage({ url: 'https://acme.example/', phones: ['+91 70015 57055'] }),
        about({ phones: ['+917001557055', '+91 70015 57055'] }),
      ],
    }));
    expect(findings).toEqual([]);
  });

  it('does not report a page that shares one of two common numbers', async () => {
    const findings = await evaluate(inconsistentBusinessPhoneRule, makeData({
      pages: [
        makePage({ phones: ['+1 415 555 0100', '+1 415 555 0199'] }),
        about({ phones: ['+1 415 555 0100'] }),
      ],
    }));
    expect(findings).toEqual([]);
  });

  it('reports a different number', async () => {
    const findings = await evaluate(inconsistentBusinessPhoneRule, makeData({
      pages: [home, about({ phones: ['+1 415 555 0199'] })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence?.some((item) => item.value?.includes('0199'))).toBe(true);
  });

  it('is not triggered when phone data is missing on one page', async () => {
    const findings = await evaluate(inconsistentBusinessPhoneRule, makeData({
      pages: [home, about({ phones: undefined })],
    }));
    expect(findings).toEqual([]);
  });
});
