import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getAccessibilityData } from '../input.js';
import { FLASH_THRESHOLD_HZ } from '../config.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  metricEvidence,
  referenceEvidence,
  stateMetadata,
  textEvidence,
} from '../evidence.js';

/** Rule 25: flashing content requiring manual review. */
export const flashingContentRule: AuditRule = {
  id: 'accessibility.flashing-content',
  title: 'Flashing content requiring manual review',
  description: 'Content that flashes at or above three times per second needs manual verification (WCAG 2.3.1).',
  category: 'accessibility',
  defaultSeverity: 'medium',
  tags: ['accessibility', 'flashing', 'wcag-2.3.1'],
  evaluate(context) {
    const data = getAccessibilityData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const flashing = page.flashing;
      if (flashing === undefined || flashing === null) {
        continue;
      }
      const flashHz = flashing.flashesPerSecond;
      const flagged = flashing.requiresManualReview === true
        || (flashHz !== undefined && flashHz !== null && flashHz >= FLASH_THRESHOLD_HZ);
      if (!flagged) {
        continue;
      }
      findings.push({
        title: 'Flashing content may violate WCAG 2.3.1',
        description: `Flashing content was observed on ${page.url}${flashHz !== undefined && flashHz !== null ? ` at ${flashHz} flashes/second` : ''}. This requires manual review; automated checks cannot confirm a violation.`,
        severity: 'medium',
        classification: 'heuristic',
        confidence: 'medium',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          referenceEvidence('WCAG reference', 'WCAG 2.3.1'),
          textEvidence('Measurement source', 'flashing observation'),
          ...(flashHz !== undefined && flashHz !== null
            ? [metricEvidence('Flash rate (Hz)', String(flashHz))]
            : []),
          ...(flashing.areaPercent !== undefined && flashing.areaPercent !== null
            ? [metricEvidence('Flashing area', `${flashing.areaPercent}%`)]
            : []),
          ...(flashing.selector !== undefined && flashing.selector !== null
            ? [attributeEvidence('Element selector', flashing.selector)]
            : []),
          textEvidence('Review state', 'manual review required'),
        ],
        recommendation: `Reduce flashing below three times per second or below the allowed area. Verify manually; flashing cannot be confirmed automatically. ${MANUAL_NOTE}`,
        metadata: stateMetadata('manual-review', { wcag: ['2.3.1'] }),
      });
    }
    return findings;
  },
};
