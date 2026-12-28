import type { AuditContext } from '@yoginetwork/contracts';
import type { AccessibilityData } from './types.js';

/** Key used inside `context.data` for the accessibility collector output. */
export const ACCESSIBILITY_DATA_KEY = 'accessibility';

/** Reads accessibility evidence; undefined when nothing was collected. */
export function getAccessibilityData(context: AuditContext): AccessibilityData | undefined {
  const value = context.data[ACCESSIBILITY_DATA_KEY];
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const candidate = value as Partial<AccessibilityData>;
  if (!Array.isArray(candidate.pages)) {
    return undefined;
  }
  return { pages: candidate.pages };
}
