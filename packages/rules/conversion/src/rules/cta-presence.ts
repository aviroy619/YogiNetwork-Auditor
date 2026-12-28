import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { ctaLabel, findViewport } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 1: a commercial page needs one clearly primary call to action. */
export const missingPrimaryCtaRule: AuditRule = {
  id: 'conversion.missing-primary-cta',
  title: 'Missing primary call to action',
  description: 'Commercial pages should guide visitors with one clearly primary call to action.',
  category: 'conversion',
  defaultSeverity: 'high',
  tags: ['conversion', 'cta'],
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
      if (page.ctas === undefined) {
        continue;
      }
      const ctas = page.ctas ?? [];
      if (ctas.some((cta) => cta.primary === true)) {
        continue;
      }
      const hasCtas = ctas.length > 0;
      const primaryStateKnown = ctas.some((cta) => cta.primary !== undefined && cta.primary !== null);
      findings.push({
        title: hasCtas ? 'No primary call to action on a commercial page' : 'No call to action on a commercial page',
        description: hasCtas
          ? `${page.url} has ${ctas.length} call(s) to action but none is marked as the primary action, so visitors are not guided towards the main conversion.`
          : `No call to action was found on ${page.url}. Commercial pages without a next step lose conversions.`,
        severity: hasCtas ? 'medium' : 'high',
        confidence: hasCtas ? (primaryStateKnown ? 'medium' : 'low') : 'high',
        classification: hasCtas ? 'heuristic' : 'confirmed',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('CTAs detected', String(ctas.length)),
          ...(hasCtas
            ? [textEvidence('CTA text', ctas.map((cta, index) => ctaLabel(cta, index)).join(', '))]
            : []),
        ],
        recommendation: `Add one visually dominant primary CTA (e.g. "Get a quote" or "Book now") and keep secondary actions less prominent. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 2: a CTA should be reachable without scrolling (heuristic warning). */
export const ctaBelowFoldRule: AuditRule = {
  id: 'conversion.cta-below-the-fold',
  title: 'CTA not visible above the fold',
  description: 'The primary call to action should be visible in the initial desktop viewport.',
  category: 'conversion',
  defaultSeverity: 'low',
  tags: ['conversion', 'cta', 'layout'],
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
      if (page.ctas === undefined || page.ctas === null || page.ctas.length === 0) {
        continue;
      }
      const desktop = findViewport(page, 'desktop');
      if (desktop === undefined) {
        continue;
      }
      const measured = page.ctas.filter(
        (cta) => cta.visibility?.desktop !== undefined && cta.visibility.desktop !== null,
      );
      if (measured.length === 0) {
        continue;
      }
      const aboveTheFold = measured.some((cta) => {
        const visibility = cta.visibility!.desktop!;
        if (visibility.visible === false) {
          return false;
        }
        if (visibility.inViewport === true) {
          return true;
        }
        if (visibility.inViewport === false) {
          return false;
        }
        return visibility.rect === undefined || visibility.rect === null
          ? true
          : visibility.rect.y < desktop.height;
      });
      if (aboveTheFold) {
        continue;
      }
      findings.push({
        title: 'No CTA visible in the initial viewport',
        description: `Every measured CTA on ${page.url} sits below the first ${desktop.height}px of the desktop viewport, so visitors must scroll before they can act.`,
        confidence: 'medium',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('Viewport height (px)', String(desktop.height)),
          textEvidence('CTAs measured', measured.map((cta, index) => ctaLabel(cta, index)).join(', ')),
        ],
        recommendation: `Move the primary CTA into the first viewport (hero section or sticky header). ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
