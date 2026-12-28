import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TECHNICAL_SEO_CONFIG,
  createTechnicalSeoEngine,
  resolveTechnicalSeoConfig,
} from '../src/index.js';
import { makeData, makePage } from './fixtures.js';

describe('technical SEO configuration', () => {
  it('exposes defaults and merges overrides', () => {
    expect(DEFAULT_TECHNICAL_SEO_CONFIG.titleMinLength).toBe(30);
    const config = resolveTechnicalSeoConfig({ titleMinLength: 10, maxCrawlDepth: 2 });

    expect(config.titleMinLength).toBe(10);
    expect(config.maxCrawlDepth).toBe(2);
    expect(config.titleMaxLength).toBe(DEFAULT_TECHNICAL_SEO_CONFIG.titleMaxLength);
  });

  it('applies thresholds through createTechnicalSeoEngine', async () => {
    const page = makePage({ title: 'Short plumber title' }); // 19 characters
    const run = (config?: Parameters<typeof createTechnicalSeoEngine>[0]) =>
      createTechnicalSeoEngine(config).run({
        target: { url: 'https://acme.example/' },
        data: { technicalSeo: makeData({ pages: [page] }) },
      });

    const defaultRun = await run();
    expect(defaultRun.findings.some((finding) => finding.ruleId === 'technical-seo.short-title')).toBe(true);

    const relaxedRun = await run({ config: { titleMinLength: 5 } });
    expect(relaxedRun.findings.some((finding) => finding.ruleId === 'technical-seo.short-title')).toBe(false);
  });
});
