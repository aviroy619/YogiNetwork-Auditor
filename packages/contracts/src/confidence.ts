/**
 * How sure the rule is that the reported issue is real and confirmed
 * by the collected evidence.
 * - high: directly observed in collected data.
 * - medium: derived from partial/normalized evidence.
 * - low: heuristic, needs manual verification (used to avoid false positives).
 */
export type Confidence = 'low' | 'medium' | 'high';

export const CONFIDENCE_LEVELS = ['low', 'medium', 'high'] as const satisfies readonly Confidence[];

export function isConfidence(value: unknown): value is Confidence {
  return typeof value === 'string' && (CONFIDENCE_LEVELS as readonly string[]).includes(value);
}
