import type { AuditCategory, AuditRule, Severity } from '@yoginetwork/contracts';

/** Filter used to select a subset of registered rules. */
export interface RuleFilter {
  categories?: readonly AuditCategory[];
  ruleIds?: readonly string[];
  severities?: readonly Severity[];
  /** Rule matches when it carries at least one of these tags. */
  includeTags?: readonly string[];
  /** Rule is excluded when it carries any of these tags. */
  excludeTags?: readonly string[];
}

/** Thrown when a rule does not carry a valid id or metadata. */
export class InvalidRuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidRuleError';
  }
}

/** Thrown when registering a rule whose id already exists. */
export class DuplicateRuleError extends Error {
  readonly ruleId: string;

  constructor(ruleId: string) {
    super(`A rule with id "${ruleId}" is already registered.`);
    this.name = 'DuplicateRuleError';
    this.ruleId = ruleId;
  }
}

function assertValidRule(rule: AuditRule): void {
  if (typeof rule.id !== 'string' || rule.id.trim() === '') {
    throw new InvalidRuleError('Rule id must be a non-empty string.');
  }
  if (typeof rule.title !== 'string' || rule.title.trim() === '') {
    throw new InvalidRuleError(`Rule "${rule.id}" must have a non-empty title.`);
  }
  if (typeof rule.evaluate !== 'function') {
    throw new InvalidRuleError(`Rule "${rule.id}" must implement evaluate().`);
  }
}

/**
 * Ordered registry of audit rules. Registration order is preserved so that
 * audit runs are reproducible.
 */
export class RuleRegistry {
  private readonly rules = new Map<string, AuditRule>();

  get size(): number {
    return this.rules.size;
  }

  register(rule: AuditRule): this {
    assertValidRule(rule);
    if (this.rules.has(rule.id)) {
      throw new DuplicateRuleError(rule.id);
    }
    this.rules.set(rule.id, rule);
    return this;
  }

  registerAll(rules: Iterable<AuditRule>): this {
    for (const rule of rules) {
      this.register(rule);
    }
    return this;
  }

  unregister(ruleId: string): boolean {
    return this.rules.delete(ruleId);
  }

  clear(): void {
    this.rules.clear();
  }

  has(ruleId: string): boolean {
    return this.rules.has(ruleId);
  }

  get(ruleId: string): AuditRule | undefined {
    return this.rules.get(ruleId);
  }

  /** All rules, in registration order. */
  list(filter: RuleFilter = {}): AuditRule[] {
    const categories = filter.categories ? new Set(filter.categories) : undefined;
    const ruleIds = filter.ruleIds ? new Set(filter.ruleIds) : undefined;
    const severities = filter.severities ? new Set(filter.severities) : undefined;
    const includeTags = filter.includeTags;
    const excludeTags = filter.excludeTags ? new Set(filter.excludeTags) : undefined;

    return [...this.rules.values()].filter((rule) => {
      if (categories && !categories.has(rule.category)) {
        return false;
      }
      if (ruleIds && !ruleIds.has(rule.id)) {
        return false;
      }
      if (severities && !severities.has(rule.defaultSeverity)) {
        return false;
      }
      const tags = rule.tags ?? [];
      if (includeTags && includeTags.length > 0 && !tags.some((tag) => includeTags.includes(tag))) {
        return false;
      }
      if (excludeTags && tags.some((tag) => excludeTags.has(tag))) {
        return false;
      }
      return true;
    });
  }
}
