import type { AuditContext } from '@yoginetwork/contracts';
import type { ConversionData } from './types.js';

/** Key used inside `context.data` for the conversion collector output. */
export const CONVERSION_DATA_KEY = 'conversion';

/**
 * Reads conversion evidence from the audit context.
 * Returns undefined when the platform collected nothing, which rules treat as
 * missing evidence (never as a confirmed issue).
 */
export function getConversionData(context: AuditContext): ConversionData | undefined {
  const value = context.data[CONVERSION_DATA_KEY];
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const candidate = value as Partial<ConversionData>;
  if (!Array.isArray(candidate.pages)) {
    return undefined;
  }
  return {
    pages: candidate.pages,
    businessContact: candidate.businessContact,
    contactFormPageUrl: candidate.contactFormPageUrl,
  };
}
