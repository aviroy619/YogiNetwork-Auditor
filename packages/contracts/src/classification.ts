/**
 * Nature of a finding, independent from how confident we are.
 * - confirmed: directly measured defect in collected evidence.
 * - heuristic: guideline deviation / warning that needs human judgement
 *   (thresholds, layout heuristics, best practices that are not errors).
 */
export type Classification = 'confirmed' | 'heuristic';

export const CLASSIFICATIONS = ['confirmed', 'heuristic'] as const satisfies readonly Classification[];

export function isClassification(value: unknown): value is Classification {
  return typeof value === 'string' && (CLASSIFICATIONS as readonly string[]).includes(value);
}
