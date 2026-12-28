import { describe, expect, it } from 'vitest';
import { technicalSeoRules, type TechnicalSeoData } from '../src/index.js';
import { findingsFor } from './fixtures.js';

/**
 * Requirement: missing collector evidence must never produce a finding.
 * A page with only its URL (every field undefined) and no site evidence must
 * keep every rule silent.
 */
const uncollected: TechnicalSeoData = {
  pages: [{ url: 'https://acme.example/' }],
  site: undefined,
};

describe('missing evidence handling', () => {
  it.each(technicalSeoRules.map((rule) => [rule.id, rule] as const))(
    '%s stays silent without collected evidence',
    async (_ruleId, rule) => {
      expect(await findingsFor(rule, uncollected)).toEqual([]);
    },
  );

  it('stays silent for an empty page list', async () => {
    for (const rule of technicalSeoRules) {
      expect(await findingsFor(rule, { pages: [] })).toEqual([]);
    }
  });

  it('stays silent when a page only exposes a status code', async () => {
    const partial: TechnicalSeoData = { pages: [{ url: 'https://acme.example/', statusCode: 200 }] };
    for (const rule of technicalSeoRules) {
      expect(await findingsFor(rule, partial)).toEqual([]);
    }
  });
});
