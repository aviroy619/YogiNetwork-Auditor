import type { AuditContext } from '@yoginetwork/contracts';
import type { PerformanceData } from './types.js';

/** Key used inside `context.data` for the performance collector output. */
export const PERFORMANCE_DATA_KEY = 'performance';

/** Reads performance evidence; undefined when nothing was collected. */
export function getPerformanceData(context: AuditContext): PerformanceData | undefined {
  const value = context.data[PERFORMANCE_DATA_KEY];
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const candidate = value as Partial<PerformanceData>;
  if (!Array.isArray(candidate.pages)) {
    return undefined;
  }
  return { pages: candidate.pages };
}
