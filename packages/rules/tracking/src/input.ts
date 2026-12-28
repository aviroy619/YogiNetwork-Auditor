import type { AuditContext } from '@yoginetwork/contracts';
import type { TrackingData } from './types.js';

/** Key used inside `context.data` for the tracking collector output. */
export const TRACKING_DATA_KEY = 'tracking';

/** Reads tracking evidence; undefined when nothing was collected. */
export function getTrackingData(context: AuditContext): TrackingData | undefined {
  const value = context.data[TRACKING_DATA_KEY];
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const candidate = value as Partial<TrackingData>;
  if (!Array.isArray(candidate.pages)) {
    return undefined;
  }
  return {
    pages: candidate.pages,
    expectations: candidate.expectations,
    providers: candidate.providers,
  };
}
