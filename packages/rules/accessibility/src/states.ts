/**
 * Explicit states for accessibility findings:
 * - confirmed: automated detector reported a violation, or a measurement confirmed a defect.
 * - manual-review: something needs human verification (axe incomplete, flashing, etc.).
 * - unverified: evidence was collected but cannot support a conclusion.
 */
export type AccessibilityFindingState = 'confirmed' | 'manual-review' | 'unverified';
