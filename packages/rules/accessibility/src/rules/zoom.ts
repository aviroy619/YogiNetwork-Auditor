import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getAccessibilityData } from '../input.js';
import { MIN_ZOOM_PERCENT } from '../config.js';
import {
  MANUAL_NOTE,
  metricEvidence,
  referenceEvidence,
  stateMetadata,
  textEvidence,
} from '../evidence.js';

/** Rule 24: content not accessible at increased zoom. */
export const zoomReflowRule: AuditRule = {
  id: 'accessibility.zoom-reflow',
  title: 'Content inaccessible at increased zoom',
  description: 'Content must remain usable when zoomed (WCAG 1.4.10 reflow).',
  category: 'accessibility',
  defaultSeverity: 'medium',
  tags: ['accessibility', 'zoom', 'wcag-1.4.10'],
  evaluate(context) {
    const data = getAccessibilityData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const zoom = page.zoom;
      if (zoom === undefined || zoom === null) {
        continue;
      }
      const zoomPercent = zoom.zoomPercent;
      if (zoomPercent === undefined || zoomPercent === null || zoomPercent < MIN_ZOOM_PERCENT) {
        continue;
      }
      const signals = [
        ...(zoom.contentClipped === true ? ['content clipped'] : []),
        ...(zoom.contentOverlap === true ? ['content overlaps'] : []),
        ...(zoom.horizontalScroll === true ? ['horizontal scrolling'] : []),
      ];
      const measured = zoom.contentClipped !== undefined
        || zoom.contentOverlap !== undefined
        || zoom.horizontalScroll !== undefined;
      if (signals.length === 0 && !measured) {
        findings.push({
          title: 'Zoom behaviour needs manual verification',
          description: `${page.url} was tested at ${zoomPercent}% zoom, but content obstruction signals were not measured.`,
          severity: 'low',
          classification: 'heuristic',
          confidence: 'low',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            referenceEvidence('WCAG reference', 'WCAG 1.4.10'),
            metricEvidence('Zoom', `${zoomPercent}%`),
            textEvidence('Measurement source', 'zoom observation'),
            textEvidence('Obstruction signals', 'not collected'),
          ],
          recommendation: `Verify manually that content reflows without clipping at high zoom. ${MANUAL_NOTE}`,
          metadata: stateMetadata('unverified', { wcag: ['1.4.10'] }),
        });
        continue;
      }
      if (signals.length === 0) {
        continue;
      }
      findings.push({
        title: 'Content is inaccessible at increased zoom',
        description: `At ${zoomPercent}% zoom, ${page.url} showed ${signals.join(', ')}, hiding content from low-vision users.`,
        confidence: 'high',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          referenceEvidence('WCAG reference', 'WCAG 1.4.10'),
          metricEvidence('Zoom', `${zoomPercent}%`),
          textEvidence('Measurement source', 'zoom observation'),
          textEvidence('Problems', signals.join(', ')),
          ...(zoom.details !== undefined && zoom.details !== null
            ? [textEvidence('Details', zoom.details)]
            : []),
        ],
        recommendation: `Support reflow at high zoom (no fixed widths, no clipping). ${MANUAL_NOTE}`,
        metadata: stateMetadata('confirmed', { wcag: ['1.4.10'] }),
      });
    }
    return findings;
  },
};
