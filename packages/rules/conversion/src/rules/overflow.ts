import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { HORIZONTAL_OVERFLOW_TOLERANCE_PX } from '../config.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence } from '../evidence.js';

/** Rule 11: measured horizontal overflow breaks the mobile layout. */
export const horizontalOverflowRule: AuditRule = {
  id: 'conversion.horizontal-overflow',
  title: 'Horizontal page overflow',
  description: 'Pages must fit the viewport without horizontal scrolling.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'mobile', 'layout'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.viewports === undefined || page.viewports === null) {
        continue;
      }
      for (const viewport of page.viewports) {
        const overflow = viewport.horizontalOverflowPx;
        if (overflow === undefined || overflow === null) {
          continue;
        }
        if (overflow <= HORIZONTAL_OVERFLOW_TOLERANCE_PX) {
          continue;
        }
        findings.push({
          title: 'Page overflows horizontally',
          description: `${page.url} scrolls ${overflow}px horizontally at the ${viewport.name} viewport (${viewport.width}px wide), which forces sideways scrolling and hides content.`,
          key: `${page.url}#overflow-${viewport.name}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Viewport', `${viewport.name} (${viewport.width}px)`),
            metricEvidence('Horizontal overflow (px)', String(overflow)),
            metricEvidence('Tolerance (px)', String(HORIZONTAL_OVERFLOW_TOLERANCE_PX)),
          ],
          recommendation: `Constrain wide images, tables and fixed-width elements with max-width: 100% and verify at 320-400px. ${MANUAL_NOTE}`,
        });
      }
    }
    return findings;
  },
};
