import { describe, expect, it } from 'vitest';
import {
  brokenExternalLinksRule,
  brokenInternalLinksRule,
  createRedirectChainRule,
  emptyAnchorTextRule,
  httpsToHttpRedirectRule,
  internalLinkToRedirectRule,
  redirectLoopRule,
  resolveTechnicalSeoConfig,
} from '../src/index.js';
import { findingsFor, pageOnly } from './fixtures.js';

const config = resolveTechnicalSeoConfig();

const brokenLink = { href: '/gone', text: 'Services', internal: true, check: { status: 'broken' as const, statusCode: 404 } };

describe('technical-seo.broken-internal-links', () => {
  it('reports a broken internal link', async () => {
    const findings = await findingsFor(brokenInternalLinksRule, pageOnly({ links: [brokenLink] }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.severity).toBe('medium');
  });

  it('passes working links and uncollected checks', async () => {
    expect(await findingsFor(brokenInternalLinksRule, pageOnly())).toEqual([]);
    expect(await findingsFor(brokenInternalLinksRule, pageOnly({
      links: [{ href: '/x', text: 'X', internal: true }],
    }))).toEqual([]);
    expect(await findingsFor(brokenInternalLinksRule, pageOnly({ links: undefined }))).toEqual([]);
  });

  it('ignores external links', async () => {
    expect(await findingsFor(brokenInternalLinksRule, pageOnly({
      links: [{ ...brokenLink, internal: false }],
    }))).toEqual([]);
  });
});

describe('technical-seo.broken-external-links', () => {
  it('reports a broken external link', async () => {
    const findings = await findingsFor(brokenExternalLinksRule, pageOnly({
      links: [{ ...brokenLink, internal: false }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('low');
  });

  it('ignores internal links and uncollected checks', async () => {
    expect(await findingsFor(brokenExternalLinksRule, pageOnly({ links: [brokenLink] }))).toEqual([]);
    expect(await findingsFor(brokenExternalLinksRule, pageOnly({ links: undefined }))).toEqual([]);
  });
});

describe('technical-seo.internal-link-to-redirect', () => {
  it('reports an internal link that targets a redirect', async () => {
    const findings = await findingsFor(internalLinkToRedirectRule, pageOnly({
      links: [{ href: '/old', text: 'Old', internal: true, redirectedTo: 'https://acme.example/new' }],
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes direct links and uncollected redirect targets', async () => {
    expect(await findingsFor(internalLinkToRedirectRule, pageOnly())).toEqual([]);
    expect(await findingsFor(internalLinkToRedirectRule, pageOnly({
      links: [{ href: '/x', text: 'X', internal: true, redirectedTo: '/x/' }],
    }))).toEqual([]);
  });
});

describe('technical-seo.redirect-chain', () => {
  it('reports chains longer than the configured maximum', async () => {
    const findings = await findingsFor(createRedirectChainRule(config), pageOnly({
      redirect: { hops: 3 },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
  });

  it('derives hops from the collected chain', async () => {
    const findings = await findingsFor(createRedirectChainRule(config), pageOnly({
      redirect: { chain: ['https://acme.example/a', 'https://acme.example/b', 'https://acme.example/c'] },
    }));
    expect(findings).toHaveLength(1);
  });

  it('accepts a single redirect, respects custom thresholds and skips uncollected hops', async () => {
    expect(await findingsFor(createRedirectChainRule(config), pageOnly({
      redirect: { hops: 1 },
    }))).toEqual([]);
    expect(await findingsFor(createRedirectChainRule({ ...config, maxRedirectHops: 3 }), pageOnly({
      redirect: { hops: 3 },
    }))).toEqual([]);
    expect(await findingsFor(createRedirectChainRule(config), pageOnly({ redirect: undefined }))).toEqual([]);
  });
});

describe('technical-seo.redirect-loop', () => {
  it('reports a redirect loop', async () => {
    const findings = await findingsFor(redirectLoopRule, pageOnly({ redirect: { loop: true } }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('passes non-looping redirects', async () => {
    expect(await findingsFor(redirectLoopRule, pageOnly({ redirect: { loop: false } }))).toEqual([]);
    expect(await findingsFor(redirectLoopRule, pageOnly({ redirect: undefined }))).toEqual([]);
  });
});

describe('technical-seo.empty-anchor-text', () => {
  it('reports links without anchor text or accessible name', async () => {
    const findings = await findingsFor(emptyAnchorTextRule, pageOnly({
      links: [{ href: '/x', text: '', internal: true }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('passes icon links with an accessible name and normal links', async () => {
    expect(await findingsFor(emptyAnchorTextRule, pageOnly({
      links: [{ href: '/x', text: null, accessibleName: 'Home', internal: true }],
    }))).toEqual([]);
    expect(await findingsFor(emptyAnchorTextRule, pageOnly())).toEqual([]);
  });
});

describe('technical-seo.https-to-http-redirect', () => {
  it('reports an HTTPS to HTTP downgrade', async () => {
    const findings = await findingsFor(httpsToHttpRedirectRule, pageOnly({
      redirect: { httpsToHttp: true },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('passes secure redirects and uncollected redirect data', async () => {
    expect(await findingsFor(httpsToHttpRedirectRule, pageOnly({ redirect: { httpsToHttp: false } }))).toEqual([]);
    expect(await findingsFor(httpsToHttpRedirectRule, pageOnly({ redirect: undefined }))).toEqual([]);
  });
});
