import type { AuditContext } from '@yoginetwork/contracts';
import type { SchemaData } from './types.js';

/** Key used inside `context.data` for the structured data collector output. */
export const SCHEMA_DATA_KEY = 'schema';

/** Reads structured data evidence; undefined when nothing was collected. */
export function getSchemaData(context: AuditContext): SchemaData | undefined {
  const value = context.data[SCHEMA_DATA_KEY];
  if (typeof value !== 'object' || value === null) {
    return undefined;
  }
  const candidate = value as Partial<SchemaData>;
  if (!Array.isArray(candidate.pages)) {
    return undefined;
  }
  return { pages: candidate.pages, site: candidate.site };
}
