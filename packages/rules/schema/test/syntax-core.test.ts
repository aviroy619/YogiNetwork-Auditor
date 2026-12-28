import { describe, expect, it } from 'vitest';
import {
  createUnrecognizedTypeRule,
  missingContextRule,
  missingTypeRule,
  invalidSyntaxRule,
} from '../src/index.js';
import { GOOGLE_RICH_RESULTS_PROFILE } from '../src/index.js';
import { entity, findingsFor, makeData, makePage, websiteEntity } from './fixtures.js';

describe('schema.invalid-syntax', () => {
  it('reports parser errors for any supported format', async () => {
    const data = makeData({
      pages: [makePage({
        syntaxErrors: [
          { format: 'json-ld', message: 'Unexpected token }', blockIndex: 0 },
          { format: 'microdata', message: 'Malformed itemscope nesting' },
          { format: 'rdfa', message: 'Unclosed property value' },
        ],
      })],
    });
    const findings = await findingsFor(invalidSyntaxRule, data);

    expect(findings).toHaveLength(3);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.severity).toBe('high');
    expect(findings.some((finding) => finding.description.includes('microdata'))).toBe(true);
    expect(findings.some((finding) => finding.description.includes('rdfa'))).toBe(true);
  });

  it('passes clean pages and skips uncollected syntax evidence', async () => {
    expect(await findingsFor(invalidSyntaxRule, makeData())).toEqual([]);
    expect(await findingsFor(invalidSyntaxRule, makeData({ pages: [makePage({ syntaxErrors: undefined })] }))).toEqual([]);
  });
});

describe('schema.missing-context', () => {
  it('reports JSON-LD entities without @context', async () => {
    const findings = await findingsFor(missingContextRule, makeData({
      pages: [makePage({ entities: [websiteEntity({ context: null })] })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('ignores microdata/RDFa and entities with a context', async () => {
    const microdata = makeData({
      pages: [makePage({ entities: [websiteEntity({ format: 'microdata', context: undefined })] })],
    });
    expect(await findingsFor(missingContextRule, microdata)).toEqual([]);
    expect(await findingsFor(missingContextRule, makeData())).toEqual([]);
  });

  it('does not report when entities were not collected', async () => {
    expect(await findingsFor(missingContextRule, makeData({ pages: [makePage({ entities: undefined })] }))).toEqual([]);
  });
});

describe('schema.missing-type', () => {
  it('reports entities without @type including nested ones', async () => {
    const findings = await findingsFor(missingTypeRule, makeData({
      pages: [makePage({
        entities: [
          websiteEntity({ types: null }),
          entity({ types: [], nested: true, properties: { price: '1' } }),
        ],
      })],
    }));
    expect(findings).toHaveLength(2);
  });

  it('passes typed entities and skips uncollected types', async () => {
    expect(await findingsFor(missingTypeRule, makeData())).toEqual([]);
    expect(await findingsFor(missingTypeRule, makeData({
      pages: [makePage({ entities: [websiteEntity({ types: undefined })] })],
    }))).toEqual([]);
  });
});

describe('schema.unrecognized-type', () => {
  const rule = createUnrecognizedTypeRule(GOOGLE_RICH_RESULTS_PROFILE);

  it('warns heuristically for types outside the profile', async () => {
    const findings = await findingsFor(rule, makeData({
      pages: [makePage({ entities: [websiteEntity({ types: ['Spaceship'] })] })],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.severity).toBe('low');
  });

  it('accepts known unvalidated types and profile types', async () => {
    const known = makeData({
      pages: [makePage({ entities: [websiteEntity({ types: ['Thing'] })] })],
    });
    expect(await findingsFor(rule, known)).toEqual([]);
    expect(await findingsFor(rule, makeData())).toEqual([]);
  });

  it('does not report uncollected type evidence', async () => {
    expect(await findingsFor(rule, makeData({
      pages: [makePage({ entities: [websiteEntity({ types: undefined })] })],
    }))).toEqual([]);
  });
});
