import { describe, expect, it } from 'vitest';
import {
  GOOGLE_RICH_RESULTS_PROFILE,
  createSchemaRules,
  extendSchemaProfile,
  schemaRules,
} from '../src/index.js';
import { findingsFor, makeData, websiteEntity } from './fixtures.js';

describe('versioned validation profile', () => {
  it('exposes an id and version and can be extended immutably', () => {
    expect(GOOGLE_RICH_RESULTS_PROFILE.id).toBe('google-rich-results');
    expect(GOOGLE_RICH_RESULTS_PROFILE.version).toBe('1.0.0');

    const extended = extendSchemaProfile(GOOGLE_RICH_RESULTS_PROFILE, {
      version: '1.1.0',
      types: { WebSite: { required: ['name', 'url', 'description'] } },
    });

    expect(extended.version).toBe('1.1.0');
    expect(extended.types.WebSite?.required).toContain('description');
    expect(GOOGLE_RICH_RESULTS_PROFILE.types.WebSite?.required).not.toContain('description');
    expect(extended.types.Product).toBeDefined();
  });

  it('applies profile patches through createSchemaRules', async () => {
    const rule = createSchemaRules({
      profilePatch: {
        version: '1.1.0',
        types: { WebSite: { required: ['name', 'url', 'description'] } },
      },
    }).find((candidate) => candidate.id === 'schema.missing-required-property');

    expect(rule).toBeDefined();
    const patched = await findingsFor(rule!, makeData());
    expect(patched).toHaveLength(1);
    expect(patched[0]?.description).toContain('description');

    const defaultRule = schemaRules.find((candidate) => candidate.id === 'schema.missing-required-property');
    expect(await findingsFor(defaultRule!, makeData())).toEqual([]);
  });

  it('registers 20 unique structured-data rules', () => {
    expect(schemaRules).toHaveLength(20);
    const ids = schemaRules.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(20);
    expect(ids.every((id) => id.startsWith('schema.'))).toBe(true);
    expect(schemaRules.every((rule) => rule.category === 'structured-data')).toBe(true);
  });

  it('accepts microdata and RDFa entities the same way as JSON-LD', async () => {
    const rule = createSchemaRules().find((candidate) => candidate.id === 'schema.missing-required-property')!;

    const microdata = await findingsFor(rule, makeData({
      pages: [{
        url: 'https://acme.example/',
        entities: [websiteEntity({ format: 'microdata', context: undefined, properties: { name: 'Acme' } })],
      }],
    }));
    const rdfa = await findingsFor(rule, makeData({
      pages: [{
        url: 'https://acme.example/',
        entities: [websiteEntity({ format: 'rdfa', context: undefined, properties: { name: 'Acme' } })],
      }],
    }));

    expect(microdata).toHaveLength(1);
    expect(rdfa).toHaveLength(1);
  });
});
