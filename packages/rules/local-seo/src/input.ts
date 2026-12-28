import type { AuditContext } from '@yoginetwork/contracts';
import type { LocalSeoData } from './types.js';

/** Key used inside `context.data` for the local SEO collector output. */
export const LOCAL_SEO_DATA_KEY = 'localSeo';

/**
 * Reads the local SEO domain data from the audit context.
 * Returns undefined when the platform did not collect local SEO evidence,
 * which rules treat as "missing evidence" instead of an issue.
 */
export function getLocalSeoData(context: AuditContext): LocalSeoData | undefined {
  const value = context.data[LOCAL_SEO_DATA_KEY];
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const candidate = value as Partial<LocalSeoData>;
  if (!Array.isArray(candidate.pages)) {
    return undefined;
  }
  return { business: candidate.business ?? null, pages: candidate.pages };
}
