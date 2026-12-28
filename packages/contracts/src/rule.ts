import type { AuditContext } from './audit.js';
import type { AuditCategory } from './category.js';
import type { FindingInput } from './finding.js';
import type { Severity } from './severity.js';

/**
 * A single, platform-independent audit rule.
 *
 * Rules must never modify the audited website: they only inspect the data
 * provided through {@link AuditContext} and report findings.
 */
export interface AuditRule {
  /** Unique, stable identifier, e.g. "technical-seo.missing-title". */
  id: string;
  title: string;
  description: string;
  category: AuditCategory;
  /** Severity used when a finding does not override it. */
  defaultSeverity: Severity;
  /** Free-form tags used for filtering, e.g. "seo", "wcag-2.1-aa". */
  tags?: readonly string[];
  evaluate(context: AuditContext): FindingInput[] | Promise<FindingInput[]>;
}
