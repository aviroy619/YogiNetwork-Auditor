import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { isPlaceholderHref, linkLabel } from '../helpers.js';
import { MANUAL_NOTE, attributeEvidence, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 5: clickable elements must lead somewhere (or handle the click explicitly). */
export const clickableWithoutDestinationRule: AuditRule = {
  id: 'conversion.clickable-without-destination',
  title: 'Clickable element without a valid destination',
  description: 'Clickable elements with placeholder hrefs confuse visitors and are not keyboard usable.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'links', 'accessibility'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.clickableElements === undefined) {
        continue;
      }
      page.clickableElements?.forEach((element, index) => {
        if (element.disabled === true) {
          return;
        }
        if (!isPlaceholderHref(element.href)) {
          return;
        }
        // A placeholder href with a click handler may be an intentional JS action.
        if (element.hasHandler === true) {
          return;
        }
        const handlerKnown = element.hasHandler === false;
        findings.push({
          title: 'Clickable element has no valid destination',
          description: `The clickable element "${linkLabel({ href: element.href, text: element.text })}" on ${page.url} uses a placeholder destination${handlerKnown ? ' and has no click handler' : ', and no click handler was detected'}.`,
          confidence: handlerKnown ? 'high' : 'low',
          classification: handlerKnown ? 'confirmed' : 'heuristic',
          key: `${page.url}#clickable-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Element', linkLabel({ href: element.href, text: element.text })),
            ...(element.selector !== undefined ? [attributeEvidence('Selector', element.selector)] : []),
            attributeEvidence('href', element.href ?? '(none)'),
            metricEvidence('Click handler', handlerKnown ? 'none' : 'not detected'),
          ],
          recommendation: `Use a real link target or a <button> for scripted actions. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
