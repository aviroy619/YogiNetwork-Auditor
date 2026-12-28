import type { AuditContext } from '@yoginetwork/contracts';
import type { TechnicalSeoData } from './types.js';

/** Key used inside `context.data` for the technical SEO collector output. */
export const TECHNICAL_SEO_DATA_KEY = 'technicalSeo';

/**
 * Reads technical SEO evidence from the audit context.
 * Returns undefined when nothing was collected so rules stay silent instead of
 * reporting missing evidence as a confirmed issue.
 */
export function getTechnicalSeoData(context: AuditContext): TechnicalSeoData | undefined {
  const value = context.data[TECHNICAL_SEO_DATA_KEY];
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const candidate = value as Partial<TechnicalSeoData>;
  if (!Array.isArray(candidate.pages)) {
    return undefined;
  }
  return { pages: candidate.pages, site: candidate.site };
}
