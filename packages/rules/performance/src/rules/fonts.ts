import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getPerformanceData } from '../input.js';
import { auditFailed, auditFor, auditItems, itemsToEvidence } from './lighthouse.js';
import {
  MANUAL_NOTE,
  lighthouseEvidence,
  measurementEvidence,
  referenceEvidence,
  textEvidence,
} from '../evidence.js';

/** Rule 26: inefficient font loading (Lighthouse audit, HTTP/CSS fallback). */
export const inefficientFontLoadingRule: AuditRule = {
  id: 'performance.inefficient-font-loading',
  title: 'Inefficient font loading',
  description: 'Fonts should use font-display swap/optional to avoid invisible text.',
  category: 'performance',
  defaultSeverity: 'low',
  tags: ['performance', 'fonts'],
  evaluate(context) {
    const data = getPerformanceData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.lighthouse !== undefined && page.lighthouse !== null) {
        const audit = auditFor(page, 'font-display');
        if (!auditFailed(audit)) {
          continue;
        }
        findings.push({
          title: 'Fonts block text rendering',
          description: `Lighthouse reports fonts on ${page.url} that do not use an efficient font-display strategy.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...lighthouseEvidence(page),
            ...(audit?.displayValue !== undefined && audit.displayValue !== null
              ? [textEvidence('Lighthouse note', audit.displayValue)]
              : []),
            textEvidence('Fonts', itemsToEvidence(auditItems(audit))),
          ],
          recommendation: `Use font-display: swap (or optional) and preload critical fonts. ${MANUAL_NOTE}`,
        });
        continue;
      }
      // HTTP/CSS fallback when no Lighthouse report exists.
      if (page.resources === undefined || page.resources === null) {
        continue;
      }
      const poorFonts = page.resources.filter((resource) => resource.type === 'font'
        && typeof resource.fontDisplay === 'string'
        && ['auto', 'block'].includes(resource.fontDisplay.trim().toLowerCase()));
      if (poorFonts.length === 0) {
        continue;
      }
      findings.push({
        title: 'Fonts use a blocking font-display value',
        description: `${poorFonts.length} font(s) on ${page.url} use font-display auto/block, which can hide text while loading.`,
        classification: 'heuristic',
        confidence: 'high',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          ...measurementEvidence('http', page.context?.device, page.context?.viewport, page.context?.conditions),
          textEvidence('Fonts', poorFonts.map((font) => `${font.url} (${font.fontDisplay})`).join(', ')),
        ],
        recommendation: `Use font-display: swap or optional for non-critical fonts. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
