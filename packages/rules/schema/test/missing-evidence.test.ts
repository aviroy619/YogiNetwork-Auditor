import { describe, expect, it } from 'vitest';
import { schemaRules } from '../src/index.js';
import { findingsFor } from './fixtures.js';

/**
 * Requirement: missing collector evidence must never produce a finding.
 * Pages without entities/syntax evidence and no site flags keep every rule silent.
 */
describe('missing evidence handling', () => {
  it.each(schemaRules.map((rule) => [rule.id, rule] as const))(
    '%s stays silent without collected evidence',
    async (_ruleId, rule) => {
      expect(await findingsFor(rule, { pages: [{ url: 'https://acme.example/' }] })).toEqual([]);
    },
  );

  it('stays silent when entities were collected but empty', async () => {
    for (const rule of schemaRules) {
      expect(await findingsFor(rule, {
        pages: [{ url: 'https://acme.example/', entities: [], syntaxErrors: [] }],
      })).toEqual([]);
    }
  });

  it('stays silent for an empty page list', async () => {
    for (const rule of schemaRules) {
      expect(await findingsFor(rule, { pages: [] })).toEqual([]);
    }
  });

  it('does not assume applicability flags were collected', async () => {
    for (const rule of schemaRules) {
      expect(await findingsFor(rule, {
        pages: [{ url: 'https://acme.example/', pageType: 'home', hasBreadcrumbNavigation: null }],
      })).toEqual([]);
    }
  });
});
