import { describe, expect, it } from 'vitest';
import { trackingRules } from '../src/index.js';
import { findingsFor } from './fixtures.js';

/** Uncollected evidence must never produce a finding. */
describe('missing evidence handling', () => {
  it.each(trackingRules.map((rule) => [rule.id, rule] as const))(
    '%s stays silent without collected evidence',
    async (_ruleId, rule) => {
      expect(await findingsFor(rule, { pages: [{ url: 'https://acme.example/' }] })).toEqual([]);
    },
  );

  it('stays silent when collections are empty', async () => {
    const page = {
      url: 'https://acme.example/',
      consent: null,
      payloadSamples: [],
      conversionEvents: [],
      serverSide: null,
    };
    for (const rule of trackingRules) {
      expect(await findingsFor(rule, { pages: [page] })).toEqual([]);
    }
  });

  it('stays silent for an empty page list', async () => {
    for (const rule of trackingRules) {
      expect(await findingsFor(rule, { pages: [] })).toEqual([]);
    }
  });
});
