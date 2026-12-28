import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 19: commercial pages should show recognisable trust signals. */
export const missingTrustSignalsRule: AuditRule = {
  id: 'conversion.missing-trust-signals',
  title: 'Missing visible trust signals',
  description: 'Commercial pages benefit from reviews, testimonials, certifications or guarantees.',
  category: 'conversion',
  defaultSeverity: 'low',
  tags: ['conversion', 'trust'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.pageType !== 'commercial') {
        continue;
      }
      if (page.trustSignals === undefined) {
        continue;
      }
      const signals = page.trustSignals;
      const checked = Object.entries(signals ?? {})
        .filter(([, value]) => value !== undefined && value !== null);
      if (checked.some(([, value]) => value === true)) {
        continue;
      }
      // Signals were collected but none was actually measured: missing evidence.
      if (signals !== null && checked.length === 0) {
        continue;
      }
      const checkedLabels = checked.map(([key]) => key);
      findings.push({
        title: 'No trust signals found on a commercial page',
        description: `No reviews, testimonials, certifications, guarantees or payment icons were detected on ${page.url}.`,
        confidence: signals === null ? 'low' : 'medium',
        classification: 'heuristic',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Signals checked', checkedLabels.length > 0 ? checkedLabels.join(', ') : '(none measured)'),
        ],
        recommendation: `Add verifiable trust signals (customer reviews, certifications, guarantee, secure-payment badges) close to the primary CTA. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 20: a page whose purpose is pricing must actually publish prices. */
export const missingPricingInformationRule: AuditRule = {
  id: 'conversion.missing-pricing-information',
  title: 'Missing pricing information',
  description: 'Pricing pages should state prices, ranges or a clear starting price.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'trust', 'pricing'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.pageType !== 'pricing') {
        continue;
      }
      if (page.pricing === undefined) {
        continue;
      }
      const pricing = page.pricing;
      const priceCount = pricing?.priceCount;
      const hasPrices = pricing?.hasPrices
        ?? (priceCount !== undefined && priceCount !== null ? priceCount > 0 : undefined);
      if (hasPrices !== false) {
        continue;
      }
      findings.push({
        title: 'Pricing page shows no prices',
        description: `${page.url} is a pricing page but no price, price range or starting price was detected. Visitors must contact the business to learn the cost.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          ...(priceCount !== undefined && priceCount !== null
            ? [metricEvidence('Prices detected', String(priceCount))]
            : []),
          textEvidence('Pricing content', 'not found'),
        ],
        recommendation: `Publish prices, price ranges or a clear "from" price, or explain why pricing is custom. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
