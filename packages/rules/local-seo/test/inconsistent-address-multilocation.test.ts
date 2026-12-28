import { describe, expect, it } from 'vitest';
import type { AuditRule } from '@yoginetwork/contracts';
import {
  inconsistentBusinessAddressRule,
  inconsistentBusinessNameRule,
  inconsistentBusinessPhoneRule,
  type LocalSeoData,
} from '../src/index.js';
import { ADDRESS, makeData, makePage } from './fixtures.js';

const evaluate = (rule: AuditRule, data: LocalSeoData) =>
  rule.evaluate({ target: { url: data.pages[0]?.url ?? 'https://acme.example/' }, data: { localSeo: data }, options: {} });

const home = makePage({ url: 'https://acme.example/' });
const about = (overrides = {}) => makePage({ url: 'https://acme.example/about', isPrimary: false, ...overrides });

describe('local-seo.inconsistent-business-address', () => {
  it('reports differing addresses with high severity', async () => {
    const findings = await evaluate(inconsistentBusinessAddressRule, makeData({
      pages: [home, about({ address: { ...ADDRESS, addressLocality: 'Shelbyville' } })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('treats abbreviation variants as equal', async () => {
    const findings = await evaluate(inconsistentBusinessAddressRule, makeData({
      pages: [home, about({
        address: {
          streetAddress: '123 Main St.',
          addressLocality: 'Springfield',
          addressRegion: 'IL',
          postalCode: '62701',
          addressCountry: 'United States',
        },
      })],
    }));
    expect(findings).toEqual([]);
  });

  it('is not triggered when an address was not collected', async () => {
    const findings = await evaluate(inconsistentBusinessAddressRule, makeData({
      pages: [home, about({ address: undefined })],
    }));
    expect(findings).toEqual([]);
  });
});

describe('multi-location businesses', () => {
  it('does not flag different branches as inconsistent', async () => {
    const data = makeData({
      business: { multiLocation: true },
      pages: [
        makePage({ url: 'https://acme.example/branch-a', locationId: 'branch-a' }),
        makePage({
          url: 'https://acme.example/branch-b',
          locationId: 'branch-b',
          businessName: 'Acme Plumbing North',
          phones: ['+1 415 555 0199'],
          address: { ...ADDRESS, addressLocality: 'Shelbyville' },
        }),
      ],
    });

    expect(await evaluate(inconsistentBusinessNameRule, data)).toEqual([]);
    expect(await evaluate(inconsistentBusinessPhoneRule, data)).toEqual([]);
    expect(await evaluate(inconsistentBusinessAddressRule, data)).toEqual([]);
  });

  it('skips unattributable pages when multi-location is declared', async () => {
    const data = makeData({
      business: { multiLocation: true },
      pages: [home, about({ businessName: 'Other Co' })],
    });
    expect(await evaluate(inconsistentBusinessNameRule, data)).toEqual([]);
  });

  it('still compares pages that share a location id', async () => {
    const data = makeData({
      business: { multiLocation: true },
      pages: [
        makePage({ url: 'https://acme.example/a1', locationId: 'branch-a' }),
        makePage({ url: 'https://acme.example/a2', locationId: 'branch-a', businessName: 'Something Else Entirely' }),
        makePage({ url: 'https://acme.example/b1', locationId: 'branch-b', businessName: 'Branch B Name' }),
      ],
    });

    const findings = await evaluate(inconsistentBusinessNameRule, data);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.key).toBe('https://acme.example/a2');
  });
});
