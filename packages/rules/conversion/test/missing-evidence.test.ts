import { describe, expect, it } from 'vitest';
import { conversionRules, type ConversionData } from '../src/index.js';
import { findingsFor } from './fixtures.js';

/**
 * Requirement: uncollected evidence must never produce a confirmed issue.
 * A page with no conversion evidence at all (all fields undefined) must not
 * trigger any rule, whatever the page type.
 */
const uncollected: ConversionData = {
  pages: [{ url: 'https://acme.example/', pageType: 'commercial' }],
  businessContact: undefined,
  contactFormPageUrl: undefined,
};

describe('missing evidence handling', () => {
  it.each(conversionRules.map((rule) => [rule.id, rule] as const))(
    '%s returns no findings when nothing was collected',
    async (_ruleId, rule) => {
      expect(await findingsFor(rule, uncollected)).toEqual([]);
    },
  );

  it('returns no findings for an empty page list', async () => {
    const empty: ConversionData = { pages: [] };
    for (const rule of conversionRules) {
      expect(await findingsFor(rule, empty)).toEqual([]);
    }
  });

  it('skips pricing checks for a pricing page without collected pricing', async () => {
    const data: ConversionData = {
      pages: [{ url: 'https://acme.example/pricing', pageType: 'pricing' }],
      businessContact: undefined,
      contactFormPageUrl: undefined,
    };
    for (const rule of conversionRules) {
      expect(await findingsFor(rule, data)).toEqual([]);
    }
  });
});
