import type { AuditCategory } from './category.js';
import type { Finding } from './finding.js';
import type { Severity } from './severity.js';

/** The page (or resource) under audit. */
export interface AuditTarget {
  url: string;
  /** URL after redirects, when known. */
  finalUrl?: string;
}

/**
 * Platform-neutral snapshot of the audited page.
 * Collectors (crawler, browser extension, CLI) populate this; the engine and
 * rules stay independent from any concrete runtime.
 */
export interface PageSnapshot {
  url?: string;
  statusCode?: number;
  html?: string;
  headers?: Record<string, string>;
}

/** Options controlling which rules run. */
export interface AuditRunOptions {
  /** Only run rules in these categories. */
  categories?: readonly AuditCategory[];
  /** Only run these rule ids. */
  ruleIds?: readonly string[];
  /** Only run rules with one of these default severities. */
  severities?: readonly Severity[];
  /** Only run rules carrying at least one of these tags. */
  includeTags?: readonly string[];
  /** Skip rules carrying any of these tags. */
  excludeTags?: readonly string[];
}

/** Context handed to every rule. */
export interface AuditContext {
  target: AuditTarget;
  /** Rule specific input data collected by the platform (DOM queries, metrics, ...). */
  data: Readonly<Record<string, unknown>>;
  options: Readonly<AuditRunOptions>;
  page?: PageSnapshot;
}

/** Input accepted by the audit engine. */
export interface AuditRunInput {
  target: AuditTarget;
  page?: PageSnapshot;
  data?: Record<string, unknown>;
  options?: AuditRunOptions;
}

export type RuleExecutionStatus = 'passed' | 'failed' | 'error';

export interface RuleExecutionError {
  name?: string;
  message: string;
}

/** Result of a single rule execution. A rule that throws never breaks the run. */
export interface RuleExecutionResult {
  ruleId: string;
  ruleTitle: string;
  category: AuditCategory;
  status: RuleExecutionStatus;
  findings: Finding[];
  durationMs: number;
  error?: RuleExecutionError;
  /** Rule did not run because of run options. */
  skipped?: boolean;
}

export interface AuditSummary {
  totalFindings: number;
  bySeverity: Record<Severity, number>;
  byCategory: Partial<Record<AuditCategory, number>>;
  rulesRegistered: number;
  rulesExecuted: number;
  rulesErrored: number;
  rulesSkipped: number;
}

/** Standardized result of a complete audit run. */
export interface AuditReport {
  target: AuditTarget;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  /** All findings, sorted by severity, category, rule id and finding id. */
  findings: Finding[];
  results: RuleExecutionResult[];
  summary: AuditSummary;
}
