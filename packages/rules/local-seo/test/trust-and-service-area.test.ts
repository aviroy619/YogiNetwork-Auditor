import { describe, expect, it } from 'vitest';
import type { AuditContext } from '@yoginetwork/contracts';
import type { LocalSeoPage } from '../src/types.js';
import { missingTrustSignalsRule } from '../src/rules/trust-signals.js';
import { missingLocationTermsRule } from '../src/rules/service-area.js';

function contextFor(pages: LocalSeoPage[]): AuditContext {
  return {
    target: { url: 'https://example.test/' },
    data: { localSeo: { pages } },
    options: {},
  };
}

const BUSINESS_PAGE: LocalSeoPage = {
  url: 'https://example.test/',
  isPrimary: true,
  businessName: 'Example Plumbing',
  phones: ['+44 113 000 0000'],
  links: [],
  jsonLd: [],
  visibleText: 'We fix leaking pipes quickly.',
};

describe('missingTrustSignalsRule', () => {
  it('reports when a local business page shows no trust signals', async () => {
    const findings = await missingTrustSignalsRule.evaluate(contextFor([BUSINESS_PAGE]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.confidence).toBe('low');
  });

  it('accepts review wording, testimonials, certifications and social links', async () => {
    const withReviews = { ...BUSINESS_PAGE, visibleText: 'Rated 4.8 out of 5 by our customers.' };
    const withTestimonials = { ...BUSINESS_PAGE, visibleText: 'Read our testimonials below.' };
    const withCertification = { ...BUSINESS_PAGE, visibleText: 'Fully insured and Gas Safe registered.' };
    const withSocial = { ...BUSINESS_PAGE, links: [{ href: 'https://www.facebook.com/example' }] };
    for (const page of [withReviews, withTestimonials, withCertification, withSocial]) {
      expect(await missingTrustSignalsRule.evaluate(contextFor([page]))).toHaveLength(0);
    }
  });

  it('accepts a structured review rating in JSON-LD', async () => {
    const page: LocalSeoPage = {
      ...BUSINESS_PAGE,
      jsonLd: [{ '@type': 'LocalBusiness', aggregateRating: { ratingValue: '4.9' } }],
    };
    expect(await missingTrustSignalsRule.evaluate(contextFor([page]))).toHaveLength(0);
  });

  it('makes no claim when there are no business details to judge', async () => {
    const page: LocalSeoPage = { url: 'https://example.test/blog', visibleText: 'Notes on gardening.' };
    expect(await missingTrustSignalsRule.evaluate(contextFor([page]))).toHaveLength(0);
  });
});

describe('missingLocationTermsRule', () => {
  const LOCAL_ADDRESS = { addressLocality: 'Leeds', addressCountry: 'GB' };

  it('reports when the known locality is absent from the title and headings', async () => {
    const page: LocalSeoPage = {
      ...BUSINESS_PAGE,
      address: LOCAL_ADDRESS,
      title: 'Home',
      h1s: ['Fast plumbing'],
      visibleText: 'We fix leaking pipes quickly.',
    };
    const findings = await missingLocationTermsRule.evaluate(contextFor([page]));
    expect(findings).toHaveLength(1);
  });

  it('accepts the locality in the title or in service-area wording', async () => {
    const inTitle: LocalSeoPage = { ...BUSINESS_PAGE, address: LOCAL_ADDRESS, title: 'Plumber in Leeds', h1s: [] };
    const inText: LocalSeoPage = {
      ...BUSINESS_PAGE,
      address: LOCAL_ADDRESS,
      title: 'Home',
      h1s: [],
      visibleText: 'We proudly serve the surrounding area.',
    };
    expect(await missingLocationTermsRule.evaluate(contextFor([inTitle]))).toHaveLength(0);
    expect(await missingLocationTermsRule.evaluate(contextFor([inText]))).toHaveLength(0);
  });

  it('makes no claim when the locality is unknown', async () => {
    const page: LocalSeoPage = { ...BUSINESS_PAGE, address: '12 High Street', title: 'Home', h1s: [] };
    expect(await missingLocationTermsRule.evaluate(contextFor([page]))).toHaveLength(0);
  });
});
