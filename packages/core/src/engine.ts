import type {
  AuditContext,
  AuditReport,
  AuditRule,
  AuditRunInput,
  AuditRunOptions,
  Finding,
  FindingInput,
  RuleExecutionResult,
} from '@yoginetwork/contracts';
import { sortFindings, standardizeFindings } from './findings.js';
import { RuleRegistry, type RuleFilter } from './registry.js';
import { summarize } from './summary.js';

export interface AuditEngineOptions {
  /** Registry to use. A new empty registry is created when omitted. */
  registry?: RuleRegistry;
  /** Clock used for timestamps. Injectable for deterministic tests. */
  now?: () => Date;
}

function toRuleFilter(options: AuditRunOptions | undefined): RuleFilter {
  if (!options) {
    return {};
  }
  const filter: RuleFilter = {};
  if (options.categories) {
    filter.categories = options.categories;
  }
  if (options.ruleIds) {
    filter.ruleIds = options.ruleIds;
  }
  if (options.severities) {
    filter.severities = options.severities;
  }
  if (options.includeTags) {
    filter.includeTags = options.includeTags;
  }
  if (options.excludeTags) {
    filter.excludeTags = options.excludeTags;
  }
  return filter;
}

function toErrorDetails(error: unknown): { name?: string; message: string } {
  if (error instanceof Error) {
    const details: { name?: string; message: string } = { message: error.message };
    if (error.name) {
      details.name = error.name;
    }
    return details;
  }
  return { message: String(error) };
}

/**
 * Platform-independent audit engine.
 *
 * Responsibilities:
 * - hold the rule registry,
 * - select the rules matching the run options,
 * - execute each rule in isolation (a failing rule never aborts the run),
 * - normalize findings and aggregate a deterministic report.
 */
export class AuditEngine {
  readonly registry: RuleRegistry;
  private readonly now: () => Date;

  constructor(options: AuditEngineOptions = {}) {
    this.registry = options.registry ?? new RuleRegistry();
    this.now = options.now ?? (() => new Date());
  }

  /** Registers one rule and returns the engine for chaining. */
  register(rule: AuditRule): this {
    this.registry.register(rule);
    return this;
  }

  /** Registers several rules and returns the engine for chaining. */
  registerAll(rules: Iterable<AuditRule>): this {
    this.registry.registerAll(rules);
    return this;
  }

  /** Runs every rule selected by the input options and returns a standardized report. */
  async run(input: AuditRunInput): Promise<AuditReport> {
    if (!input || typeof input.target?.url !== 'string' || input.target.url.trim() === '') {
      throw new TypeError('Audit run requires a target url.');
    }

    const startedAt = this.now();
    const options: AuditRunOptions = input.options ?? {};
    const context: AuditContext = {
      target: input.target,
      data: input.data ?? {},
      options,
    };
    if (input.page !== undefined) {
      (context as { page?: AuditContext['page'] }).page = input.page;
    }

    const selectedRules = this.registry.list(toRuleFilter(options));
    const selectedIds = new Set(selectedRules.map((rule) => rule.id));
    const results: RuleExecutionResult[] = [];
    const findings: Finding[] = [];

    for (const rule of selectedRules) {
      results.push(await this.executeRule(rule, context));
    }

    for (const result of results) {
      findings.push(...result.findings);
    }

    // Rules that exist but were filtered out are reported as skipped.
    const skippedRules = this.registry
      .list()
      .filter((rule) => !selectedIds.has(rule.id));
    for (const rule of skippedRules) {
      results.push({
        ruleId: rule.id,
        ruleTitle: rule.title,
        category: rule.category,
        status: 'passed',
        findings: [],
        durationMs: 0,
        skipped: true,
      });
    }

    const finishedAt = this.now();
    const rulesErrored = results.filter((result) => result.status === 'error').length;

    return {
      target: input.target,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
      findings: sortFindings(findings),
      results,
      summary: summarize({
        findings,
        rulesRegistered: this.registry.size,
        rulesExecuted: results.filter((result) => result.skipped !== true).length,
        rulesErrored,
        rulesSkipped: skippedRules.length,
      }),
    };
  }

  private async executeRule(rule: AuditRule, context: AuditContext): Promise<RuleExecutionResult> {
    const startedAt = this.now();
    try {
      const inputs: readonly FindingInput[] = (await rule.evaluate(context)) ?? [];
      const ruleFindings = standardizeFindings(rule, inputs);
      const finishedAt = this.now();
      return {
        ruleId: rule.id,
        ruleTitle: rule.title,
        category: rule.category,
        status: ruleFindings.length > 0 ? 'failed' : 'passed',
        findings: ruleFindings,
        durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
      };
    } catch (error) {
      const finishedAt = this.now();
      return {
        ruleId: rule.id,
        ruleTitle: rule.title,
        category: rule.category,
        status: 'error',
        findings: [],
        durationMs: Math.max(0, finishedAt.getTime() - startedAt.getTime()),
        error: toErrorDetails(error),
      };
    }
  }
}
