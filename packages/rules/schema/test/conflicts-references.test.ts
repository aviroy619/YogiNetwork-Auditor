import { describe, expect, it } from 'vitest';
import {
  brokenIdReferenceRule,
  conflictingEntityIdsRule,
  conflictingEntityPropertiesRule,
  type SchemaEntity,
} from '../src/index.js';
import { entity, findingsFor, makeData, makePage, websiteEntity } from './fixtures.js';

const pageWith = (entities: readonly SchemaEntity[] | undefined) =>
  makeData({ pages: [makePage({ entities })] });

describe('schema.conflicting-entity-id', () => {
  it('reports the same @id declared with different content', async () => {
    const findings = await findingsFor(conflictingEntityIdsRule, pageWith([
      entity({ id: '#org', properties: { name: 'Acme Plumbing', url: 'https://acme.example/' } }),
      entity({ id: '#org', properties: { name: 'Acme Drains', url: 'https://acme.example/' }, blockIndex: 1 }),
    ]));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('#org');
  });

  it('passes identical duplicate definitions, single entities and uncollected data', async () => {
    const duplicate = entity({ id: '#org', properties: { name: 'Acme', url: 'https://acme.example/' } });
    expect(await findingsFor(conflictingEntityIdsRule, pageWith([duplicate, { ...duplicate }]))).toEqual([]);
    expect(await findingsFor(conflictingEntityIdsRule, makeData())).toEqual([]);
    expect(await findingsFor(conflictingEntityIdsRule, pageWith(undefined))).toEqual([]);
  });
});

describe('schema.conflicting-entity-property', () => {
  it('reports contradictory scalar values across entities of one type', async () => {
    const findings = await findingsFor(conflictingEntityPropertiesRule, pageWith([
      entity({ id: '#a', properties: { name: 'Acme Plumbing', url: 'https://acme.example/' } }),
      entity({ id: '#b', properties: { name: 'Different Co', url: 'https://acme.example/' }, blockIndex: 1 }),
    ]));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.description).toContain('name');
  });

  it('passes consistent values and uncollected data', async () => {
    expect(await findingsFor(conflictingEntityPropertiesRule, pageWith([
      entity({ id: '#a' }),
      entity({ id: '#b', blockIndex: 1 }),
    ]))).toEqual([]);
    expect(await findingsFor(conflictingEntityPropertiesRule, pageWith(undefined))).toEqual([]);
  });
});

describe('schema.broken-id-reference', () => {
  it('reports local @id references that are not declared', async () => {
    const findings = await findingsFor(brokenIdReferenceRule, pageWith([
      websiteEntity({ properties: { name: 'Acme', url: 'https://acme.example/', publisher: { '@id': '#org' } } }),
    ]));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === '#org')).toBe(true);
  });

  it('resolves declared references and ignores external absolute URLs', async () => {
    const resolved = pageWith([
      websiteEntity({ properties: { name: 'Acme', url: 'https://acme.example/', publisher: { '@id': '#org' } } }),
      entity({ id: '#org' }),
    ]);
    expect(await findingsFor(brokenIdReferenceRule, resolved)).toEqual([]);

    const external = pageWith([
      websiteEntity({ properties: { name: 'Acme', url: 'https://acme.example/', publisher: { '@id': 'https://external.example/org' } } }),
    ]);
    expect(await findingsFor(brokenIdReferenceRule, external)).toEqual([]);
  });

  it('does not report when properties were not collected', async () => {
    expect(await findingsFor(brokenIdReferenceRule, pageWith([
      websiteEntity({ properties: undefined }),
    ]))).toEqual([]);
    expect(await findingsFor(brokenIdReferenceRule, pageWith(undefined))).toEqual([]);
  });
});
