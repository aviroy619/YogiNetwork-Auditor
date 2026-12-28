import { describe, expect, it } from 'vitest';
import type { AuditRule } from '@yoginetwork/contracts';
import { DuplicateRuleError, InvalidRuleError, RuleRegistry } from '../src/index.js';

function createRule(overrides: Partial<AuditRule> & Pick<AuditRule, 'id'>): AuditRule {
  return {
    title: `Rule ${overrides.id}`,
    description: `Description for ${overrides.id}`,
    category: 'technical-seo',
    defaultSeverity: 'medium',
    evaluate: () => [],
    ...overrides,
  };
}

describe('RuleRegistry', () => {
  it('registers rules and preserves registration order', () => {
    const registry = new RuleRegistry();
    registry.register(createRule({ id: 'rule-a' }));
    registry.register(createRule({ id: 'rule-b' }));
    registry.register(createRule({ id: 'rule-c' }));

    expect(registry.size).toBe(3);
    expect(registry.list().map((rule) => rule.id)).toEqual(['rule-a', 'rule-b', 'rule-c']);
    expect(registry.has('rule-b')).toBe(true);
    expect(registry.get('rule-b')?.id).toBe('rule-b');
    expect(registry.get('missing')).toBeUndefined();
  });

  it('rejects duplicate rule ids', () => {
    const registry = new RuleRegistry();
    registry.register(createRule({ id: 'dup' }));

    expect(() => registry.register(createRule({ id: 'dup' }))).toThrow(DuplicateRuleError);
  });

  it('rejects rules without an id or title', () => {
    const registry = new RuleRegistry();

    expect(() => registry.register(createRule({ id: '   ' }))).toThrow(InvalidRuleError);
    expect(() => registry.register(createRule({ id: 'no-title', title: '' }))).toThrow(InvalidRuleError);
  });

  it('registerAll, unregister and clear manage the rule set', () => {
    const registry = new RuleRegistry();
    registry.registerAll([createRule({ id: 'a' }), createRule({ id: 'b' })]);

    expect(registry.size).toBe(2);
    expect(registry.unregister('a')).toBe(true);
    expect(registry.unregister('a')).toBe(false);
    expect(registry.list().map((rule) => rule.id)).toEqual(['b']);

    registry.clear();
    expect(registry.size).toBe(0);
  });

  it('filters by category, rule id, severity and tags', () => {
    const registry = new RuleRegistry();
    registry.registerAll([
      createRule({
        id: 'seo-a',
        category: 'technical-seo',
        defaultSeverity: 'high',
        tags: ['seo', 'crawl'],
      }),
      createRule({
        id: 'perf-a',
        category: 'performance',
        defaultSeverity: 'low',
        tags: ['speed'],
      }),
      createRule({
        id: 'a11y-a',
        category: 'accessibility',
        defaultSeverity: 'high',
        tags: ['seo', 'wcag'],
      }),
    ]);

    expect(registry.list({ categories: ['performance'] }).map((rule) => rule.id)).toEqual(['perf-a']);
    expect(registry.list({ ruleIds: ['a11y-a', 'seo-a'] }).map((rule) => rule.id)).toEqual(['seo-a', 'a11y-a']);
    expect(registry.list({ severities: ['high'] }).map((rule) => rule.id)).toEqual(['seo-a', 'a11y-a']);
    expect(registry.list({ includeTags: ['seo'] }).map((rule) => rule.id)).toEqual(['seo-a', 'a11y-a']);
    expect(registry.list({ excludeTags: ['seo'] }).map((rule) => rule.id)).toEqual(['perf-a']);
  });
});
