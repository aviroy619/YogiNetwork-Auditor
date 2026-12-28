import type { AuditCategory } from './category.js';
import type { Classification } from './classification.js';
import type { Confidence } from './confidence.js';
import type { Severity } from './severity.js';

/** Kind of evidence attached to a finding. Evidence must never contain PII we do not control. */
export type EvidenceType = 'html' | 'attribute' | 'text' | 'header' | 'metric' | 'reference' | 'other';

export interface FindingEvidence {
  type: EvidenceType;
  /** Human readable label, e.g. "Meta description" or "LCP". */
  label?: string;
  /** CSS selector when the evidence originates from a DOM element. */
  selector?: string;
  /** Raw value excerpt (truncated by the producer). */
  value?: string;
  /** Additional context, explanation or measurement detail. */
  detail?: string;
}

/**
 * Standardized finding produced by the audit engine.
 * A rule never returns this shape directly: it returns {@link FindingInput}
 * and the engine normalizes it.
 */
export interface Finding {
  /** Deterministic identifier: `${ruleId}:${key}` or `${ruleId}:${index}`. */
  id: string;
  ruleId: string;
  category: AuditCategory;
  severity: Severity;
  /** How sure we are the issue is real. Defaults to "high" unless a rule says otherwise. */
  confidence: Confidence;
  /** Confirmed defect vs heuristic warning. Defaults to "confirmed" unless a rule says otherwise. */
  classification: Classification;
  title: string;
  description: string;
  evidence: FindingEvidence[];
  recommendation?: string;
  /** Where the issue was found, e.g. a URL or selector. */
  location?: string;
  metadata?: Record<string, unknown>;
}

/** What a rule returns per issue. The engine fills in id, ruleId, category and severity. */
export interface FindingInput {
  title: string;
  description: string;
  /** Overrides the rule's default severity. */
  severity?: Severity;
  /** Overrides the default "high" confidence. */
  confidence?: Confidence;
  /** Overrides the default "confirmed" classification. */
  classification?: Classification;
  evidence?: FindingEvidence[];
  recommendation?: string;
  location?: string;
  metadata?: Record<string, unknown>;
  /** Stable discriminator used to build the finding id, e.g. a URL or element id. */
  key?: string;
}
