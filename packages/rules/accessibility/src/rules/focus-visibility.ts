import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getAccessibilityData } from '../input.js';
import { elementEvidence, observationsFor } from './keyboard.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  htmlEvidence,
  referenceEvidence,
  stateMetadata,
  textEvidence,
} from '../evidence.js';

/** Rule 15: focused elements without a visible focus indicator. */
export const missingFocusIndicatorRule: AuditRule = {
  id: 'accessibility.missing-focus-indicator',
  title: 'Missing visible focus indicators',
  description: 'Focused elements must show a visible focus indicator.',
  category: 'accessibility',
  defaultSeverity: 'medium',
  tags: ['accessibility', 'focus', 'wcag-2.4.7'],
  evaluate(context) {
    const data = getAccessibilityData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const observations = observationsFor(page, 'focus-indicator');
      if (observations === undefined) {
        continue;
      }
      observations.forEach((observation, index) => {
        if (observation.focusVisible !== false) {
          return;
        }
        findings.push({
          title: 'Focused element has no visible focus indicator',
          description: `A focusable element on ${page.url} showed no visible focus indicator when focused, which disorients keyboard users.`,
          confidence: 'high',
          key: `${page.url}#focus-indicator-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            referenceEvidence('WCAG reference', 'WCAG 2.4.7'),
            textEvidence('Measurement source', 'keyboard observation'),
            ...elementEvidence(observation),
            ...htmlEvidence(observation.html),
          ],
          recommendation: `Keep or add a visible :focus-visible style; never remove outlines without a replacement. ${MANUAL_NOTE}`,
          metadata: stateMetadata('confirmed', { wcag: ['2.4.7'] }),
        });
      });
    }
    return findings;
  },
};

/** Rule 16: focused elements obscured by other content. */
export const obscuredFocusRule: AuditRule = {
  id: 'accessibility.obscured-focused-element',
  title: 'Obscured focused elements',
  description: 'The focused element must not be hidden behind sticky or overlay content.',
  category: 'accessibility',
  defaultSeverity: 'medium',
  tags: ['accessibility', 'focus', 'wcag-2.4.11'],
  evaluate(context) {
    const data = getAccessibilityData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const observations = observationsFor(page, 'obscured');
      if (observations === undefined) {
        continue;
      }
      observations.forEach((observation, index) => {
        if (typeof observation.obscuredBy !== 'string' || observation.obscuredBy.trim() === '') {
          return;
        }
        findings.push({
          title: 'Focused element is obscured',
          description: `When focused, an element on ${page.url} is covered by ${observation.obscuredBy}, hiding it from view.`,
          confidence: 'high',
          key: `${page.url}#obscured-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            referenceEvidence('WCAG reference', 'WCAG 2.4.11'),
            textEvidence('Measurement source', 'keyboard observation'),
            ...elementEvidence(observation),
            ...htmlEvidence(observation.html),
            attributeEvidence('Obscured by', observation.obscuredBy),
          ],
          recommendation: `Reserve space for sticky bars or add scroll-margin so focused elements remain visible. ${MANUAL_NOTE}`,
          metadata: stateMetadata('confirmed', { wcag: ['2.4.11'] }),
        });
      });
    }
    return findings;
  },
};
