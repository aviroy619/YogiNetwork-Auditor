import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { ctaLabel } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 3: CTA destinations checked by the collector must not be broken. */
export const brokenCtaDestinationRule: AuditRule = {
  id: 'conversion.broken-cta-destination',
  title: 'Broken CTA destination',
  description: 'Calls to action must lead to a working destination.',
  category: 'conversion',
  defaultSeverity: 'high',
  tags: ['conversion', 'cta', 'links'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.ctas === undefined) {
        continue;
      }
      page.ctas?.forEach((cta, index) => {
        const destination = cta.destination;
        if (destination === undefined || destination === null) {
          return;
        }
        const brokenByStatus = destination.status === 'broken';
        const brokenByCode = destination.statusCode !== undefined
          && destination.statusCode !== null
          && destination.statusCode >= 400;
        if (!brokenByStatus && !brokenByCode) {
          return;
        }
        findings.push({
          title: 'CTA leads to a broken destination',
          description: `The CTA "${ctaLabel(cta, index)}" on ${page.url} points to ${destination.href}, which the collector reported as broken.`,
          key: `${page.url}#cta-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('CTA', ctaLabel(cta, index)),
            textEvidence('Destination', destination.href),
            ...(destination.statusCode !== undefined && destination.statusCode !== null
              ? [metricEvidence('HTTP status', String(destination.statusCode))]
              : []),
            ...(destination.reason !== undefined && destination.reason !== null && destination.reason !== ''
              ? [textEvidence('Collector note', destination.reason)]
              : []),
          ],
          recommendation: `Point the CTA to a working page and verify the redirect target. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};

/** Rule 14: a CTA rendered on desktop but hidden on mobile. */
export const ctaHiddenOnMobileRule: AuditRule = {
  id: 'conversion.cta-hidden-on-mobile',
  title: 'CTA hidden on mobile',
  description: 'Calls to action available on desktop must stay available on mobile.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'cta', 'mobile'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.ctas === undefined) {
        continue;
      }
      page.ctas?.forEach((cta, index) => {
        const desktop = cta.visibility?.desktop;
        const mobile = cta.visibility?.mobile;
        if (desktop === undefined || desktop === null || mobile === undefined || mobile === null) {
          return;
        }
        if (desktop.visible !== true || mobile.visible !== false) {
          return;
        }
        findings.push({
          title: 'CTA is hidden on mobile',
          description: `The CTA "${ctaLabel(cta, index)}" is rendered on desktop but hidden on mobile viewports on ${page.url}.`,
          key: `${page.url}#cta-mobile-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('CTA', ctaLabel(cta, index)),
            textEvidence('Desktop visibility', 'visible'),
            textEvidence('Mobile visibility', 'hidden'),
          ],
          recommendation: `Keep the primary CTA visible on small screens or provide an equivalent sticky CTA. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
