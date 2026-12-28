import { describe, expect, it } from 'vitest';
import type { AuditContext, AuditRule, FindingInput } from '@yoginetwork/contracts';
import { AuditEngine, RuleRegistry } from '../src/index.js';

const BASE_TIME = Date.UTC(2026, 0, 1, 0, 0, 0);

function stepClock(stepMs = 10): () => Date {
  let ticks = 0;
  return () => new Date(BASE_TIME + ticks++ * stepMs);
}

function createRule(
  overrides: Partial<AuditRule> & Pick<AuditRule, 'id'>,
  findings: FindingInput[] | ((context: AuditContext) => FindingInput[] | Promise<FindingInput[]>) = [],
): AuditRule {
  return {
    title: `Rule ${overrides.id}`,
    description: `Description for ${overrides.id}`,
    category: 'technical-seo',
    defaultSeverity: 'medium',
    evaluate: (context) => (typeof findings === 'function' ? findings(context) : findings),
    ...overrides,
  };
}

describe('AuditEngine', () => {
  it('runs registered rules and returns a standardized, sorted report', async () => {
    const engine = new AuditEngine({ now: stepClock() });
    engine.registerAll([
      createRule({ id: 'a.low' }, [{ title: 'Low issue', description: 'Low.', severity: 'low' }]),
      createRule({ id: 'b.high' }, [
        { title: 'High issue', description: 'High.', key: 'h1' },
        { title: 'High issue 2', description: 'High 2.', severity: 'critical' },
      ]),
      createRule({ id: 'c.clean' }, []),
    ]);

    const report = await engine.run({ target: { url: 'https://example.com/' } });

    expect(report.target.url).toBe('https://example.com/');
    expect(report.startedAt).toBe('2026-01-01T00:00:00.000Z');
    expect(report.durationMs).toBeGreaterThanOrEqual(0);
    expect(report.findings.map((finding) => finding.id)).toEqual([
      'b.high:2',
      'b.high:h1',
      'a.low:1',
    ]);
    expect(report.findings[0]).toMatchObject({
      ruleId: 'b.high',
      category: 'technical-seo',
      severity: 'critical',
      title: 'High issue 2',
      evidence: [],
    });
    expect(report.results.map((result) => [result.ruleId, result.status])).toEqual([
      ['a.low', 'failed'],
      ['b.high', 'failed'],
      ['c.clean', 'passed'],
    ]);
    expect(report.summary).toEqual({
      totalFindings: 3,
      bySeverity: { critical: 1, high: 0, medium: 1, low: 1, info: 0 },
      byCategory: { 'technical-seo': 3 },
      rulesRegistered: 3,
      rulesExecuted: 3,
      rulesErrored: 0,
      rulesSkipped: 0,
    });
  });

  it('passes target, page, data and options to every rule', async () => {
    let received: AuditContext | undefined;
    const engine = new AuditEngine();
    engine.register(
      createRule({ id: 'context' }, (context) => {
        received = context;
        return [{ title: 'Seen', description: `Data for ${context.target.url}` }];
      }),
    );

    await engine.run({
      target: { url: 'https://example.com/page' },
      page: { statusCode: 200, html: '<html></html>' },
      data: { metaDescription: '' },
      options: { categories: ['technical-seo'] },
    });

    expect(received?.target.url).toBe('https://example.com/page');
    expect(received?.page?.statusCode).toBe(200);
    expect(received?.data).toEqual({ metaDescription: '' });
    expect(received?.options).toEqual({ categories: ['technical-seo'] });
  });

  it('selects rules by options and reports filtered rules as skipped', async () => {
    const executed: string[] = [];
    const track = (id: string, category: AuditRule['category'] = 'technical-seo'): AuditRule =>
      createRule({ id, category, tags: id.includes('tag') ? ['special'] : [] }, () => {
        executed.push(id);
        return [{ title: id, description: id }];
      });

    const engine = new AuditEngine();
    engine.registerAll([track('seo'), track('perf-tag', 'performance')]);

    const report = await engine.run({
      target: { url: 'https://example.com/' },
      options: { categories: ['technical-seo'] },
    });

    expect(executed).toEqual(['seo']);
    expect(report.summary.rulesExecuted).toBe(1);
    expect(report.summary.rulesSkipped).toBe(1);
    expect(report.results.find((result) => result.ruleId === 'perf-tag')?.skipped).toBe(true);
    expect(report.findings.map((finding) => finding.ruleId)).toEqual(['seo']);
  });

  it('isolates rule errors so other rules still run', async () => {
    const engine = new AuditEngine({ now: stepClock() });
    engine.registerAll([
      createRule({ id: 'broken' }, () => {
        throw new Error('boom');
      }),
      createRule({ id: 'healthy' }, [{ title: 'Still found', description: 'Works.' }]),
    ]);

    const report = await engine.run({ target: { url: 'https://example.com/' } });

    const broken = report.results.find((result) => result.ruleId === 'broken');
    expect(broken?.status).toBe('error');
    expect(broken?.error).toEqual({ name: 'Error', message: 'boom' });
    expect(broken?.findings).toEqual([]);
    expect(report.findings).toHaveLength(1);
    expect(report.summary.rulesExecuted).toBe(2);
    expect(report.summary.rulesErrored).toBe(1);
  });

  it('reports invalid finding ids as rule errors', async () => {
    const engine = new AuditEngine();
    engine.register(
      createRule({ id: 'dupes' }, [
        { title: 'x', description: 'x', key: 'same' },
        { title: 'y', description: 'y', key: 'same' },
      ]),
    );

    const report = await engine.run({ target: { url: 'https://example.com/' } });

    expect(report.results[0]?.status).toBe('error');
    expect(report.results[0]?.error?.message).toMatch(/duplicate finding id/);
  });

  it('awaits asynchronous rules', async () => {
    const engine = new AuditEngine();
    engine.register(
      createRule({ id: 'async' }, async () => {
        await Promise.resolve();
        return [{ title: 'Async finding', description: 'Resolved.' }];
      }),
    );

    const report = await engine.run({ target: { url: 'https://example.com/' } });

    expect(report.findings).toHaveLength(1);
    expect(report.findings[0]?.severity).toBe('medium');
  });

  it('requires a target url', async () => {
    const engine = new AuditEngine();

    await expect(engine.run({ target: { url: '  ' } })).rejects.toThrow(TypeError);
    await expect(engine.run({} as never)).rejects.toThrow(TypeError);
  });

  it('accepts an external registry and chains registrations', async () => {
    const registry = new RuleRegistry();
    const engine = new AuditEngine({ registry });

    expect(engine.register(createRule({ id: 'one' }))).toBe(engine);
    expect(engine.registerAll([createRule({ id: 'two' })])).toBe(engine);
    expect(registry.size).toBe(2);

    const report = await engine.run({ target: { url: 'https://example.com/' } });
    expect(report.summary.rulesRegistered).toBe(2);
    expect(report.findings).toEqual([]);
  });
});
