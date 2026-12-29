import { describe, expect, it } from 'vitest';
import { missingOpeningHoursRule, missingMapsLinkRule, missingTrustSignalsRule } from '../src/index.js';
import { findingsFor, makeData, makePage, HOURS, HEALTHY_LINKS } from './fixtures.js';

describe('cross-page missing local business checks', () => {
  it('reports one finding when no page has opening hours, maps, or trust signals', async () => {
    const pages = [makePage({ jsonLd: [], openingHours: [], links: [], visibleText: '' }), makePage({ url: 'https://acme.example/contact', isPrimary: false, jsonLd: [], openingHours: [], links: [], visibleText: '' })];
    expect(await findingsFor(missingOpeningHoursRule, makeData({ pages }))).toHaveLength(1);
    expect(await findingsFor(missingMapsLinkRule, makeData({ pages }))).toHaveLength(1);
    expect(await findingsFor(missingTrustSignalsRule, makeData({ pages }))).toHaveLength(1);
  });

  it('reports no finding when any page has each detail', async () => {
    const pages = [makePage({ jsonLd: [], openingHours: [], links: [], visibleText: '' }), makePage({ url: 'https://acme.example/contact', isPrimary: false, openingHours: HOURS, links: HEALTHY_LINKS, visibleText: 'Customers rate us 5 out of 5 stars.' })];
    expect(await findingsFor(missingOpeningHoursRule, makeData({ pages }))).toEqual([]);
    expect(await findingsFor(missingMapsLinkRule, makeData({ pages }))).toEqual([]);
    expect(await findingsFor(missingTrustSignalsRule, makeData({ pages }))).toEqual([]);
  });
});
