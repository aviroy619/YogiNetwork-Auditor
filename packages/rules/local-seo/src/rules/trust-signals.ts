import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getLocalSeoData } from '../input.js';
import { formatAddressValue, isBlank } from '../normalize.js';
import { selectPrimaryPages } from '../pages.js';
import { metricEvidence, referenceEvidence } from '../evidence.js';

const REVIEW_WORDING = /\b(customer reviews?|google reviews?|reviews? from|\d(?:\.\d)?\s*(?:out of|\/)\s*5 stars?|rated \d)/i;
const TESTIMONIAL_WORDING = /\btestimonials?\b|what (?:our|my) (?:customers|clients) (?:say|think)/i;
const CERTIFICATION_WORDING = /\b(certified|accredited|licensed|insured|chartered|registered with|member of)\b/i;
const SOCIAL_HOSTS = ['facebook.com', 'instagram.com', 'linkedin.com', 'x.com', 'twitter.com', 'youtube.com', 'tiktok.com'];
const MAX_JSON_DEPTH = 8;

/** True when parsed JSON-LD contains a review rating (AggregateRating or Review). */
function hasStructuredReview(value: unknown, depth = 0): boolean {
  if (depth > MAX_JSON_DEPTH || typeof value !== 'object' || value === null) {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasStructuredReview(item, depth + 1));
  }
  const record = value as Record<string, unknown>;
  const type = record['@type'];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((entry) => entry === 'AggregateRating' || entry === 'Review')) {
    return true;
  }
  if ('aggregateRating' in record) {
    return true;
  }
  return Object.values(record).some((item) => hasStructuredReview(item, depth + 1));
}

function isSocialLink(href: string): boolean {
  try {
    const host = new URL(href).hostname.replace(/^www\./, '');
    return SOCIAL_HOSTS.some((social) => host === social || host.endsWith(`.${social}`));
  } catch {
    return false;
  }
}

/**
 * Trust signals that customers look for: reviews, testimonials, certifications or memberships,
 * and links to a business's social profiles. Wording checks are heuristics, so this rule is
 * classified as heuristic with low confidence.
 */
export const missingTrustSignalsRule: AuditRule = {
  id: 'local-seo.missing-trust-signals',
  title: 'No trust signals found',
  description: 'No reviews, testimonials, certifications or social profile links were found on the audited pages.',
  category: 'local-seo',
  defaultSeverity: 'low',
  tags: ['local-seo', 'trust'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const pages = data.pages;
    const hasBusinessDetails = pages.some((page) =>
      !isBlank(page.businessName ?? null)
      || (page.address !== undefined && page.address !== null && !isBlank(formatAddressValue(page.address)))
      || (page.phones?.length ?? 0) > 0);
    if (!hasBusinessDetails) {
      return [];
    }

    const found: string[] = [];
    if (pages.some((page) => (page.jsonLd ?? []).some((block) => hasStructuredReview(block)))) {
      found.push('structured review ratings');
    }
    const visibleText = pages.map((page) => page.visibleText ?? '').join('\n');
    if (REVIEW_WORDING.test(visibleText)) {
      found.push('review wording');
    }
    if (TESTIMONIAL_WORDING.test(visibleText)) {
      found.push('testimonials');
    }
    if (CERTIFICATION_WORDING.test(visibleText)) {
      found.push('certification or membership wording');
    }
    if (pages.some((page) => (page.links ?? []).some((link) => isSocialLink(link.href)))) {
      found.push('social profile links');
    }
    if (found.length > 0) {
      return [];
    }

    const targetUrl = selectPrimaryPages(pages)[0]?.url ?? context.target.url;
    const finding: FindingInput = {
      title: 'No trust signals found',
      description: data.pages.length > 1
        ? `None of the ${data.pages.length} audited business pages has reviews, testimonials, certifications or social profile links.`
        : `${targetUrl}: no reviews, testimonials, certifications or social profile links were detected on the audited pages.`,
      confidence: 'low',
      classification: 'heuristic',
      key: targetUrl,
      location: targetUrl,
      evidence: [
        referenceEvidence('Page', targetUrl),
        metricEvidence('Pages checked', String(pages.length)),
      ],
      recommendation: 'If the business has reviews, testimonials, certifications or social profiles, publish them on the site. Manual change only: this auditor never modifies the website.',
    };
    return [finding];
  },
};
