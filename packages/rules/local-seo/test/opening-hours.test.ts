import { describe, expect, it } from 'vitest';
import type { AuditRule } from '@yoginetwork/contracts';
import {
  inconsistentOpeningHoursRule,
  missingOpeningHoursRule,
  type LocalSeoData,
  type LocalSeoPage,
} from '../src/index.js';
import { HOURS, findingsFor, localBusinessJsonLd, makeData, makePage } from './fixtures.js';

const evaluate = (rule: AuditRule, pages: readonly LocalSeoPage[]) =>
  findingsFor(rule, makeData({ pages }));

const evaluateData = (rule: AuditRule, data: LocalSeoData) => findingsFor(rule, data);

const pageWith = (overrides = {}) => [makePage(overrides)];

describe('local-seo.missing-opening-hours', () => {
  it('reports a LocalBusiness node without hours when none are visible', async () => {
    const findings = await evaluate(missingOpeningHoursRule, pageWith({
      jsonLd: localBusinessJsonLd({ openingHoursSpecification: undefined }),
      openingHours: [],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
  });

  it('reports when hours were collected and are empty', async () => {
    const findings = await evaluate(missingOpeningHoursRule, pageWith({
      jsonLd: [],
      openingHours: null,
    }));
    expect(findings).toHaveLength(1);
  });

  it('passes when structured data declares hours', async () => {
    expect(await evaluate(missingOpeningHoursRule, pageWith({ openingHours: [] }))).toEqual([]);
  });

  it('passes when visible hours exist', async () => {
    const findings = await evaluate(missingOpeningHoursRule, pageWith({
      jsonLd: localBusinessJsonLd({ openingHoursSpecification: undefined }),
      openingHours: HOURS,
    }));
    expect(findings).toEqual([]);
  });

  it('does not report when hours exist on another page', async () => {
    const findings = await evaluate(missingOpeningHoursRule, [
      makePage({ jsonLd: [], openingHours: [] }),
      makePage({ url: 'https://acme.example/contact', isPrimary: false, jsonLd: [], openingHours: HOURS }),
    ]);
    expect(findings).toEqual([]);
  });

  it('does not report when nothing was collected', async () => {
    const findings = await evaluate(missingOpeningHoursRule, pageWith({
      jsonLd: undefined,
      openingHours: undefined,
    }));
    expect(findings).toEqual([]);
  });
});

describe('local-seo.inconsistent-opening-hours', () => {
  it('reports hours that differ across pages with medium confidence (tie)', async () => {
    const findings = await evaluate(inconsistentOpeningHoursRule, [
      makePage({ url: 'https://acme.example/' }),
      makePage({
        url: 'https://acme.example/contact',
        isPrimary: false,
        openingHours: [{ day: 'monday', opens: '10:00', closes: '18:00' }],
      }),
    ]);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.location).toBe('https://acme.example/contact');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('ignores equivalent hours written in another format', async () => {
    const findings = await evaluate(inconsistentOpeningHoursRule, [
      makePage({ url: 'https://acme.example/' }),
      makePage({
        url: 'https://acme.example/contact',
        isPrimary: false,
        openingHours: [
          { day: 'monday', opens: '9:00', closes: '5:00 pm' },
          { day: 'tuesday', opens: '9am', closes: '5pm' },
        ],
      }),
    ]);
    expect(findings).toEqual([]);
  });

  it('does not compare pages of different locations', async () => {
    const findings = await evaluateData(inconsistentOpeningHoursRule, makeData({
      business: { multiLocation: true },
      pages: [
        makePage({ url: 'https://acme.example/a', locationId: 'a' }),
        makePage({
          url: 'https://acme.example/b',
          locationId: 'b',
          openingHours: [{ day: 'monday', opens: '10:00', closes: '18:00' }],
        }),
      ],
    }));
    expect(findings).toEqual([]);
  });

  it('does not report for a single page or uncollected hours', async () => {
    expect(await evaluate(inconsistentOpeningHoursRule, [makePage()])).toEqual([]);
    const findings = await evaluate(inconsistentOpeningHoursRule, [
      makePage(),
      makePage({ url: 'https://acme.example/x', isPrimary: false, openingHours: undefined }),
    ]);
    expect(findings).toEqual([]);
  });
});
