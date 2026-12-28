import { describe, expect, it } from 'vitest';
import { accessibilityRules } from '../src/index.js';
import { findingsFor } from './fixtures.js';

/** Uncollected evidence must never produce a finding. */
describe('missing evidence handling', () => {
  it.each(accessibilityRules.map((rule) => [rule.id, rule] as const))(
    '%s stays silent without collected evidence',
    async (_ruleId, rule) => {
      expect(await findingsFor(rule, { pages: [{ url: 'https://acme.example/' }] })).toEqual([]);
    },
  );

  it('stays silent when axe buckets and observations are empty', async () => {
    const page = {
      url: 'https://acme.example/',
      axe: {},
      document: null,
      elements: [],
      keyboard: [],
      media: [],
      zoom: null,
      flashing: null,
    };
    for (const rule of accessibilityRules) {
      expect(await findingsFor(rule, { pages: [page] })).toEqual([]);
    }
  });

  it('stays silent for an empty page list', async () => {
    for (const rule of accessibilityRules) {
      expect(await findingsFor(rule, { pages: [] })).toEqual([]);
    }
  });
});
