import { describe, expect, it } from 'vitest';
import { performanceRules } from '../src/index.js';
import { findingsFor } from './fixtures.js';

/** Uncollected evidence must never produce a finding. */
describe('missing evidence handling', () => {
  it.each(performanceRules.map((rule) => [rule.id, rule] as const))(
    '%s stays silent without collected evidence',
    async (_ruleId, rule) => {
      expect(await findingsFor(rule, { pages: [{ url: 'https://acme.example/' }] })).toEqual([]);
    },
  );

  it('stays silent for empty resource, metric and report collections', async () => {
    const page = {
      url: 'https://acme.example/',
      resources: [],
      metrics: null,
      field: null,
      lighthouse: null,
      server: null,
      redirect: null,
    };
    for (const rule of performanceRules) {
      expect(await findingsFor(rule, { pages: [page] })).toEqual([]);
    }
  });

  it('stays silent for an empty page list', async () => {
    for (const rule of performanceRules) {
      expect(await findingsFor(rule, { pages: [] })).toEqual([]);
    }
  });
});
