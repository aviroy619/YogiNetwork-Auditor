import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { AccessibilityPage, KeyboardObservation } from '../types.js';
import { getAccessibilityData } from '../input.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  htmlEvidence,
  referenceEvidence,
  stateMetadata,
  textEvidence,
} from '../evidence.js';

export function observationsFor(
  page: AccessibilityPage,
  kind: KeyboardObservation['kind'],
): KeyboardObservation[] | undefined {
  if (page.keyboard === undefined || page.keyboard === null) {
    return undefined;
  }
  return page.keyboard.filter((entry) => entry.kind === kind);
}

export function elementEvidence(observation: KeyboardObservation): ReturnType<typeof attributeEvidence>[] {
  return [
    ...(observation.selector !== undefined && observation.selector !== null
      ? [attributeEvidence('Element selector', observation.selector)]
      : []),
    ...(observation.role !== undefined && observation.role !== null
      ? [textEvidence('Role', observation.role)]
      : []),
  ];
}

/** Rule 13: interactive elements that cannot be reached with the keyboard. */
export const keyboardInaccessibleRule: AuditRule = {
  id: 'accessibility.keyboard-inaccessible',
  title: 'Keyboard-inaccessible interactive elements',
  description: 'Interactive controls must be reachable and operable with the keyboard.',
  category: 'accessibility',
  defaultSeverity: 'medium',
  tags: ['accessibility', 'keyboard', 'wcag-2.1.1'],
  evaluate(context) {
    const data = getAccessibilityData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const observations = observationsFor(page, 'focus');
      if (observations === undefined) {
        continue;
      }
      observations.forEach((observation, index) => {
        if (observation.disabled === true || observation.reachableByTab !== false) {
          return;
        }
        findings.push({
          title: 'Interactive element cannot be reached by keyboard',
          description: `An interactive element on ${page.url} is not reachable with the Tab key, so keyboard users cannot operate it.`,
          confidence: 'high',
          key: `${page.url}#keyboard-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            referenceEvidence('WCAG reference', 'WCAG 2.1.1'),
            textEvidence('Measurement source', 'keyboard observation'),
            ...elementEvidence(observation),
            ...htmlEvidence(observation.html),
            textEvidence('Reachable by Tab', 'no'),
            ...(observation.focusable !== undefined && observation.focusable !== null
              ? [textEvidence('Focusable', observation.focusable ? 'yes' : 'no')]
              : []),
          ],
          recommendation: `Use a native button/link or add tabindex="0" with keyboard handlers. ${MANUAL_NOTE}`,
          metadata: stateMetadata('confirmed', { wcag: ['2.1.1'] }),
        });
      });
    }
    return findings;
  },
};

/** Rule 14: keyboard focus traps. */
export const keyboardTrapRule: AuditRule = {
  id: 'accessibility.keyboard-trap',
  title: 'Keyboard trap',
  description: 'Keyboard focus must not be trapped inside a component.',
  category: 'accessibility',
  defaultSeverity: 'high',
  tags: ['accessibility', 'keyboard', 'wcag-2.1.2'],
  evaluate(context) {
    const data = getAccessibilityData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const observations = observationsFor(page, 'trap');
      if (observations === undefined) {
        continue;
      }
      observations.forEach((observation, index) => {
        if (observation.trapped !== true) {
          return;
        }
        findings.push({
          title: 'Keyboard focus is trapped',
          description: `Focus traps were observed inside a component on ${page.url}, preventing keyboard users from leaving it.`,
          confidence: 'high',
          key: `${page.url}#trap-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            referenceEvidence('WCAG reference', 'WCAG 2.1.2'),
            textEvidence('Measurement source', 'keyboard observation'),
            ...elementEvidence(observation),
            ...htmlEvidence(observation.html),
          ],
          recommendation: `Allow escape (Esc or Tab) from the component unless it is a modal that can be closed. ${MANUAL_NOTE}`,
          metadata: stateMetadata('confirmed', { wcag: ['2.1.2'] }),
        });
      });
    }
    return findings;
  },
};
