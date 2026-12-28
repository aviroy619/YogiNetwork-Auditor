import { describe, expect, it } from 'vitest';
import {
  invalidBreadcrumbPositionsRule,
  missingBreadcrumbSchemaRule,
  missingOrganizationSchemaRule,
} from '../src/index.js';
import { breadcrumbEntity, entity, findingsFor, makeData, makePage, websiteEntity } from './fixtures.js';

describe('schema.missing-organization', () => {
  it('reports a home page without Organization markup when expected', async () => {
    const data = makeData({
      site: { organizationExpected: true },
      pages: [makePage({ pageType: 'home', entities: [websiteEntity()] })],
    });
    const findings = await findingsFor(missingOrganizationSchemaRule, data);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
  });

  it('passes pages with Organization/LocalBusiness markup', async () => {
    const data = makeData({
      site: { organizationExpected: true },
      pages: [makePage({ pageType: 'home', entities: [entity()] })],
    });
    expect(await findingsFor(missingOrganizationSchemaRule, data)).toEqual([]);
  });

  it('does not assume applicability without site flags or collected entities', async () => {
    expect(await findingsFor(missingOrganizationSchemaRule, makeData({
      pages: [makePage({ pageType: 'home', entities: [websiteEntity()] })],
    }))).toEqual([]);
    expect(await findingsFor(missingOrganizationSchemaRule, makeData({
      site: { organizationExpected: true },
      pages: [makePage({ pageType: 'other', entities: [websiteEntity()] })],
    }))).toEqual([]);
    expect(await findingsFor(missingOrganizationSchemaRule, makeData({
      site: { organizationExpected: true },
      pages: [makePage({ pageType: 'home', entities: undefined })],
    }))).toEqual([]);
  });
});

describe('schema.missing-breadcrumb', () => {
  it('reports missing BreadcrumbList when visible breadcrumbs exist', async () => {
    const data = makeData({
      pages: [makePage({ pageType: 'category', hasBreadcrumbNavigation: true, entities: [websiteEntity()] })],
    });
    const findings = await findingsFor(missingBreadcrumbSchemaRule, data);
    expect(findings).toHaveLength(1);
  });

  it('reports missing BreadcrumbList for expected non-home pages', async () => {
    const data = makeData({
      site: { breadcrumbsExpected: true },
      pages: [makePage({ pageType: 'category', entities: [websiteEntity()] })],
    });
    expect(await findingsFor(missingBreadcrumbSchemaRule, data)).toHaveLength(1);
  });

  it('passes pages with breadcrumb markup and skips inapplicable pages', async () => {
    const withMarkup = makeData({
      pages: [makePage({ pageType: 'category', hasBreadcrumbNavigation: true, entities: [breadcrumbEntity()] })],
    });
    expect(await findingsFor(missingBreadcrumbSchemaRule, withMarkup)).toEqual([]);

    const home = makeData({
      site: { breadcrumbsExpected: true },
      pages: [makePage({ pageType: 'home', entities: [websiteEntity()] })],
    });
    expect(await findingsFor(missingBreadcrumbSchemaRule, home)).toEqual([]);
    expect(await findingsFor(missingBreadcrumbSchemaRule, makeData())).toEqual([]);
  });

  it('does not report when entities were not collected', async () => {
    const data = makeData({
      pages: [makePage({ hasBreadcrumbNavigation: true, entities: undefined })],
    });
    expect(await findingsFor(missingBreadcrumbSchemaRule, data)).toEqual([]);
  });
});

describe('schema.invalid-breadcrumb-positions', () => {
  it('reports non-sequential positions', async () => {
    const data = makeData({
      pages: [makePage({
        entities: [breadcrumbEntity({
          properties: {
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home' },
              { '@type': 'ListItem', position: 3, name: 'Services' },
            ],
          },
        })],
      })],
    });
    const findings = await findingsFor(invalidBreadcrumbPositionsRule, data);

    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value?.includes('position 3'))).toBe(true);
  });

  it('reports missing positions', async () => {
    const data = makeData({
      pages: [makePage({
        entities: [breadcrumbEntity({
          properties: {
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home' },
              { '@type': 'ListItem', name: 'Services' },
            ],
          },
        })],
      })],
    });
    expect(await findingsFor(invalidBreadcrumbPositionsRule, data)).toHaveLength(1);
  });

  it('passes sequential breadcrumbs and uncollected data', async () => {
    const data = makeData({ pages: [makePage({ entities: [breadcrumbEntity()] })] });
    expect(await findingsFor(invalidBreadcrumbPositionsRule, data)).toEqual([]);
    expect(await findingsFor(invalidBreadcrumbPositionsRule, makeData())).toEqual([]);
    expect(await findingsFor(invalidBreadcrumbPositionsRule, makeData({
      pages: [makePage({ entities: undefined })],
    }))).toEqual([]);
  });
});
