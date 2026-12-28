import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getConversionData } from '../input.js';
import { MIN_TOUCH_TARGET_PX, OVERLAP_RATIO_THRESHOLD } from '../config.js';
import { findViewport, isRendered, overlapRatio } from '../helpers.js';
import { MANUAL_NOTE, attributeEvidence, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 12: interactive elements measured on mobile must be large enough to tap. */
export const smallTouchTargetsRule: AuditRule = {
  id: 'conversion.small-touch-targets',
  title: 'Small touch targets',
  description: 'Touch targets should be at least 24x24 CSS pixels.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['conversion', 'mobile', 'accessibility'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const mobile = findViewport(page, 'mobile');
      if (mobile === undefined || mobile.interactiveElements === undefined || mobile.interactiveElements === null) {
        continue;
      }
      mobile.interactiveElements.forEach((element, index) => {
        if (!isRendered(element)) {
          return;
        }
        const rect = element.rect;
        if (rect === undefined || rect === null || rect.width <= 0 || rect.height <= 0) {
          return;
        }
        if (rect.width >= MIN_TOUCH_TARGET_PX && rect.height >= MIN_TOUCH_TARGET_PX) {
          return;
        }
        findings.push({
          title: 'Touch target is too small',
          description: `A touch target on ${page.url} measures ${Math.round(rect.width)}x${Math.round(rect.height)}px on mobile, below the ${MIN_TOUCH_TARGET_PX}px minimum.`,
          key: `${page.url}#touch-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Element', element.text ?? element.selector ?? `#${index + 1}`),
            ...(element.selector !== undefined ? [attributeEvidence('Selector', element.selector)] : []),
            metricEvidence('Size (px)', `${Math.round(rect.width)}x${Math.round(rect.height)}`),
            metricEvidence('Minimum (px)', String(MIN_TOUCH_TARGET_PX)),
          ],
          recommendation: `Increase the tappable area with padding or min-width/min-height so each target is at least ${MIN_TOUCH_TARGET_PX}px. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};

/** Rule 13: overlapping interactive elements are a heuristic mobile usability warning. */
export const overlappingInteractiveElementsRule: AuditRule = {
  id: 'conversion.overlapping-interactive-elements',
  title: 'Overlapping interactive elements',
  description: 'Interactive elements should not overlap, otherwise taps hit the wrong target.',
  category: 'conversion',
  defaultSeverity: 'low',
  tags: ['conversion', 'mobile', 'layout'],
  evaluate(context) {
    const data = getConversionData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const mobile = findViewport(page, 'mobile');
      if (mobile === undefined || mobile.interactiveElements === undefined || mobile.interactiveElements === null) {
        continue;
      }
      const elements = mobile.interactiveElements
        .map((element, index) => ({ element, index }))
        .filter(({ element }) => isRendered(element)
          && element.rect !== undefined
          && element.rect !== null
          && element.rect.width > 0
          && element.rect.height > 0);

      // Cap the report so a broken layout cannot flood the audit.
      for (let a = 0; a < elements.length && findings.length < 10; a += 1) {
        for (let b = a + 1; b < elements.length && findings.length < 10; b += 1) {
          const first = elements[a]!;
          const second = elements[b]!;
          const ratio = overlapRatio(first.element.rect!, second.element.rect!);
          if (ratio < OVERLAP_RATIO_THRESHOLD) {
            continue;
          }
          findings.push({
            title: 'Interactive elements overlap on mobile',
            description: `Two interactive elements on ${page.url} overlap by ${Math.round(ratio * 100)}% at the mobile viewport, so taps may hit the wrong control.`,
            confidence: 'medium',
            key: `${page.url}#overlap-${first.index + 1}-${second.index + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('Element A', first.element.text ?? first.element.selector ?? `#${first.index + 1}`),
              textEvidence('Element B', second.element.text ?? second.element.selector ?? `#${second.index + 1}`),
              metricEvidence('Overlap', `${Math.round(ratio * 100)}%`),
            ],
            recommendation: `Separate the controls with spacing or reflow them in the mobile layout. ${MANUAL_NOTE}`,
          });
        }
      }
    }
    return findings;
  },
};
