import type { AuditReport, AuditRule, Finding } from '@yoginetwork/contracts';
import { AuditEngine } from '@yoginetwork/core';
import type { TechnicalSeoData, TechnicalSeoPage } from '../src/index.js';

export const SITEMAP_URL = 'https://acme.example/sitemap.xml';

export function makePage(overrides: Partial<TechnicalSeoPage> = {}): TechnicalSeoPage {
  return {
    url: 'https://acme.example/',
    finalUrl: 'https://acme.example/',
    statusCode: 200,
    title: 'Acme Plumbing – Emergency Plumber in Springfield',
    metaDescription: 'Acme Plumbing provides emergency plumbing repairs, installations and maintenance across Springfield with licensed technicians and clear pricing.',
    headings: [
      { level: 1, text: 'Emergency plumbing in Springfield' },
      { level: 2, text: 'Services' },
      { level: 3, text: 'Repairs' },
    ],
    wordCount: 800,
    mainContentHash: 'hash-home',
    robots: { index: true, noindex: false, directives: ['index', 'follow'], blockedByRobots: false },
    intentionalNoindex: false,
    canonical: 'https://acme.example/',
    canonicalCount: 1,
    canonicalTarget: { url: 'https://acme.example/', statusCode: 200, noindex: false },
    links: [
      {
        href: '/services',
        text: 'Services',
        internal: true,
        check: { url: 'https://acme.example/services', status: 'ok', statusCode: 200 },
      },
    ],
    resources: [{ url: 'https://acme.example/app.js', type: 'script' }],
    images: [
      { src: '/hero.jpg', alt: 'Plumber fixing a sink', check: { status: 'ok', statusCode: 200 } },
    ],
    soft404: { isSoft404: false },
    isOrphan: false,
    crawlDepth: 1,
    ...overrides,
  };
}

export function makeData(overrides: Partial<TechnicalSeoData> = {}): TechnicalSeoData {
  const { pages, site, ...rest } = overrides;
  return {
    ...rest,
    pages: pages ?? [makePage()],
    site: {
      robotsTxt: { exists: true, statusCode: 200, blocksSite: false },
      sitemap: {
        url: SITEMAP_URL,
        fetched: true,
        statusCode: 200,
        urls: [
          {
            url: 'https://acme.example/',
            statusCode: 200,
            noindex: false,
            canonicalUrl: 'https://acme.example/',
          },
        ],
      },
      crawlCoverage: { sufficient: true, coverageRatio: 1, pagesDiscovered: 1, pagesAudited: 1 },
      ...site,
    },
  };
}

export async function runRule(rule: AuditRule, data: TechnicalSeoData): Promise<AuditReport> {
  const engine = new AuditEngine();
  engine.register(rule);
  return engine.run({ target: { url: 'https://acme.example/' }, data: { technicalSeo: data } });
}

export async function findingsFor(rule: AuditRule, data: TechnicalSeoData): Promise<Finding[]> {
  return (await runRule(rule, data)).findings;
}

export const pageOnly = (overrides: Partial<TechnicalSeoPage> = {}) =>
  makeData({ pages: [makePage(overrides)] });
