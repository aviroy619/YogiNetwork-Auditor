import { describe, expect, it } from 'vitest';
import {
  blockedByRobotsRule,
  conflictingRobotsRule,
  unexpectedNoindexRule,
} from '../src/index.js';
import { findingsFor, makeData, pageOnly } from './fixtures.js';

describe('technical-seo.unexpected-noindex', () => {
  it('reports an unexpected noindex', async () => {
    const findings = await findingsFor(unexpectedNoindexRule, pageOnly({
      robots: { index: false, noindex: true, directives: ['noindex'] },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
  });

  it('respects intentional noindex', async () => {
    const findings = await findingsFor(unexpectedNoindexRule, pageOnly({
      intentionalNoindex: true,
      robots: { index: false, noindex: true, directives: ['noindex'] },
    }));
    expect(findings).toEqual([]);
  });

  it('passes indexable pages and uncollected robots data', async () => {
    expect(await findingsFor(unexpectedNoindexRule, pageOnly())).toEqual([]);
    expect(await findingsFor(unexpectedNoindexRule, pageOnly({ robots: undefined }))).toEqual([]);
  });
});

describe('technical-seo.blocked-by-robots', () => {
  it('reports a page disallowed by robots.txt', async () => {
    const findings = await findingsFor(blockedByRobotsRule, pageOnly({
      robots: { blockedByRobots: true, index: true },
    }));
    expect(findings).toHaveLength(1);
  });

  it('reports a site-wide disallow once', async () => {
    const data = makeData({ site: { robotsTxt: { exists: true, blocksSite: true } } });
    const findings = await findingsFor(blockedByRobotsRule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.title).toMatch(/whole site/);
  });

  it('passes allowed pages and uncollected robots.txt evidence', async () => {
    expect(await findingsFor(blockedByRobotsRule, makeData())).toEqual([]);
    expect(await findingsFor(blockedByRobotsRule, makeData({ site: undefined }))).toEqual([]);
  });
});

describe('technical-seo.conflicting-robots-directives', () => {
  it('reports index and noindex directives together', async () => {
    const findings = await findingsFor(conflictingRobotsRule, pageOnly({
      robots: { index: true, directives: ['index', 'noindex'] },
    }));
    expect(findings).toHaveLength(1);
  });

  it('honours a collector conflict flag', async () => {
    const findings = await findingsFor(conflictingRobotsRule, pageOnly({ robots: { conflict: true } }));
    expect(findings).toHaveLength(1);
  });

  it('passes consistent directives and uncollected robots', async () => {
    expect(await findingsFor(conflictingRobotsRule, pageOnly())).toEqual([]);
    expect(await findingsFor(conflictingRobotsRule, pageOnly({ robots: undefined }))).toEqual([]);
  });
});
