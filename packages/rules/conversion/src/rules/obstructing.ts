import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 15: a popup that covers the primary content blocks conversion. */
export const popupObstructingContentRule: AuditRule = {
  id: 'conversion.popup-obstructing-content',
  title: 'Popup obstructing primary content',
  description: 'Popups must not cover the main content visitors came for.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'overlays', 'mobile'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.popups === undefined || page.popups === null) {
        continue;
      }
      page.popups.forEach((popup, index) => {
        if (popup.visible !== true) {
          return;
        }
        // Only measured obstruction is reported; unknown state is missing evidence.
        if (popup.coversPrimaryContent !== true) {
          return;
        }
        findings.push({
          title: 'Popup covers the primary content',
          description: `A ${popup.kind ?? 'popup'} on ${page.url} is visible and covers the primary content, forcing visitors to dismiss it before they can read or act.`,
          key: `${page.url}#popup-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Popup type', popup.kind ?? 'popup'),
            ...(popup.viewport !== undefined && popup.viewport !== null
              ? [metricEvidence('Viewport', popup.viewport)]
              : []),
            textEvidence('Covers primary content', 'yes'),
            ...(popup.dismissible !== undefined && popup.dismissible !== null
              ? [textEvidence('Dismissible', popup.dismissible ? 'yes' : 'no')]
              : []),
          ],
          recommendation: `Show the popup after the main content is consumed, make it dismissible and avoid full-screen overlays on mobile. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};

/** Rule 16: sticky headers/footers must not hide content or controls. */
export const stickyElementObstructingContentRule: AuditRule = {
  id: 'conversion.sticky-element-obstructing-content',
  title: 'Sticky element obstructing content',
  description: 'Sticky headers, footers and CTAs must not cover content or controls.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'overlays', 'mobile'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.stickyElements === undefined || page.stickyElements === null) {
        continue;
      }
      page.stickyElements.forEach((sticky, index) => {
        const coversContent = sticky.coversContent === true;
        const coversControls = sticky.coversControls === true;
        if (!coversContent && !coversControls) {
          return;
        }
        const coveredParts = [
          ...(coversContent ? ['content'] : []),
          ...(coversControls ? ['controls'] : []),
        ];
        findings.push({
          title: 'Sticky element obstructs the page',
          description: `A sticky ${sticky.kind ?? 'element'} on ${page.url} covers ${coveredParts.join(' and ')}, hiding information or blocking interaction.`,
          key: `${page.url}#sticky-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Sticky element', sticky.kind ?? 'sticky element'),
            textEvidence('Covers', coveredParts.join(', ')),
            ...(sticky.viewport !== undefined && sticky.viewport !== null
              ? [metricEvidence('Viewport', sticky.viewport)]
              : []),
            ...(sticky.heightPx !== undefined && sticky.heightPx !== null
              ? [metricEvidence('Height (px)', String(sticky.heightPx))]
              : []),
          ],
          recommendation: `Reserve space for sticky elements (scroll-margin/padding) or shrink them so content and controls stay reachable. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
