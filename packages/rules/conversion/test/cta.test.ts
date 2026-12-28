import { describe, expect, it } from 'vitest';
import {
  brokenCtaDestinationRule,
  ctaBelowFoldRule,
  ctaHiddenOnMobileRule,
  missingPrimaryCtaRule,
  type ConversionPage,
} from '../src/index.js';
import { findingsFor, makeCta, makeData, makePage } from './fixtures.js';

const withPage = (overrides: Partial<ConversionPage>) => makeData({ pages: [makePage(overrides)] });

describe('conversion.missing-primary-cta', () => {
  it('reports a commercial page without any CTA', async () => {
    const findings = await findingsFor(missingPrimaryCtaRule, withPage({ ctas: [] }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.confidence).toBe('high');
    expect(findings[0]?.recommendation).toMatch(/Manual fix only/);
  });

  it('reports a page where no CTA is marked primary', async () => {
    const findings = await findingsFor(missingPrimaryCtaRule, withPage({
      ctas: [makeCta({ primary: false }), makeCta({ text: 'Learn more', primary: false })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
  });

  it('is heuristic when the primary flag was not collected', async () => {
    const findings = await findingsFor(missingPrimaryCtaRule, withPage({
      ctas: [makeCta({ primary: null })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.confidence).toBe('low');
  });

  it('passes with a primary CTA and skips non-commercial pages', async () => {
    expect(await findingsFor(missingPrimaryCtaRule, withPage({}))).toEqual([]);
    expect(await findingsFor(missingPrimaryCtaRule, withPage({ pageType: 'content', ctas: [] }))).toEqual([]);
  });

  it('does not assume a CTA requirement when page type is unknown', async () => {
    expect(await findingsFor(missingPrimaryCtaRule, withPage({ pageType: null, ctas: [] }))).toEqual([]);
  });
});

describe('conversion.cta-below-the-fold', () => {
  it('warns when every measured CTA sits below the desktop fold', async () => {
    const findings = await findingsFor(ctaBelowFoldRule, withPage({
      ctas: [makeCta({
        visibility: {
          desktop: { visible: true, inViewport: false, rect: { x: 24, y: 900, width: 220, height: 48 } },
        },
      })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('low');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('derives fold position from the rect when inViewport was not measured', async () => {
    const findings = await findingsFor(ctaBelowFoldRule, withPage({
      ctas: [makeCta({ visibility: { desktop: { visible: true, rect: { x: 0, y: 1200, width: 200, height: 40 } } } })],
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes when a CTA is above the fold', async () => {
    expect(await findingsFor(ctaBelowFoldRule, withPage({}))).toEqual([]);
  });

  it('does not report without desktop measurements', async () => {
    expect(await findingsFor(ctaBelowFoldRule, withPage({
      viewports: [],
      ctas: [makeCta({ visibility: { mobile: { visible: true, inViewport: true } } })],
    }))).toEqual([]);
  });
});

describe('conversion.broken-cta-destination', () => {
  it('reports a destination the collector marked broken', async () => {
    const findings = await findingsFor(brokenCtaDestinationRule, withPage({
      ctas: [makeCta({ destination: { href: '/quote', status: 'broken', statusCode: 404 } })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.confidence).toBe('high');
    expect(findings[0]?.evidence.some((item) => item.value === '404')).toBe(true);
  });

  it('reports a destination with an error status code even without a status flag', async () => {
    const findings = await findingsFor(brokenCtaDestinationRule, withPage({
      ctas: [makeCta({ destination: { href: '/quote', statusCode: 500 } })],
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes working destinations and does not crawl unverified ones', async () => {
    expect(await findingsFor(brokenCtaDestinationRule, withPage({}))).toEqual([]);
    expect(await findingsFor(brokenCtaDestinationRule, withPage({
      ctas: [makeCta({ destination: { href: '/quote', status: 'unchecked' } })],
    }))).toEqual([]);
  });
});

describe('conversion.cta-hidden-on-mobile', () => {
  it('reports a CTA visible on desktop but hidden on mobile', async () => {
    const findings = await findingsFor(ctaHiddenOnMobileRule, withPage({
      ctas: [makeCta({
        visibility: {
          desktop: { visible: true, inViewport: true },
          mobile: { visible: false },
        },
      })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('passes when the CTA is visible on mobile', async () => {
    expect(await findingsFor(ctaHiddenOnMobileRule, withPage({}))).toEqual([]);
  });

  it('does not report without mobile measurements', async () => {
    expect(await findingsFor(ctaHiddenOnMobileRule, withPage({
      ctas: [makeCta({ visibility: { desktop: { visible: true, inViewport: true } } })],
    }))).toEqual([]);
  });
});
