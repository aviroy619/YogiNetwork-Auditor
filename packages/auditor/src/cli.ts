import { parseArgs } from 'node:util';
import { writeFile } from 'node:fs/promises';
import { renderJsonReport, renderMarkdownReport } from '@yoginetwork/reporting';
import type { DnsLookup, HttpTransport } from '@yoginetwork/crawler';
import { auditSite, type AuditCategory, type AuditResult } from './index.js';

declare const __PACKAGE_VERSION__: string;

const categories: readonly AuditCategory[] = ['local-seo', 'technical-seo', 'structured-data', 'performance', 'accessibility', 'analytics', 'conversion'];
const severityRank: Record<string, number> = { low: 1, medium: 2, high: 3, critical: 4 };

export function parseArguments(argv: readonly string[]) {
  return parseArgs({
    args: [...argv],
    allowPositionals: true,
    options: {
      help: { type: 'boolean' },
      version: { type: 'boolean' },
      site: { type: 'boolean' },
      browser: { type: 'boolean' },
      category: { type: 'string' },
      format: { type: 'string', default: 'text' },
      output: { type: 'string' },
      'max-pages': { type: 'string', default: '100' },
      'fail-on': { type: 'string' },
    },
  });
}

function normalizeUrl(input: string): string {
  const value = /^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : `https://${input}`;
  const parsed = new URL(value);
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname || !parsed.hostname.includes('.')) {
    throw new Error(`Invalid URL: ${input}`);
  }
  return parsed.toString();
}

function progressLine(event: unknown): string {
  if (typeof event !== 'object' || event === null) {
    return 'Progress: auditing';
  }
  const value = event as { crawled?: number; discovered?: number; page?: { finalUrl?: string; url?: string }; url?: string };
  const current = value.crawled ?? 0;
  const total = value.discovered ?? 0;
  const url = value.page?.finalUrl ?? value.page?.url ?? value.url ?? 'site';
  return `[${current}/${total}] ${url}`;
}

function textReport(result: AuditResult, url: string): string {
  const lines = [`Yogi Network Audit: ${url}`, `Pages audited: ${result.pagesAudited}`, '', 'Totals:'];
  for (const [severity, count] of Object.entries(result.report.summary.bySeverity)) {
    lines.push(`${severity}: ${count}`);
  }
  const findings = [...result.report.findings].sort((left, right) => (severityRank[right.severity] ?? 0) - (severityRank[left.severity] ?? 0));
  const groups = new Map<string, typeof findings>();
  for (const finding of findings) {
    groups.set(finding.ruleId, [...(groups.get(finding.ruleId) ?? []), finding]);
  }
  for (const [rule, entries] of groups) {
    lines.push('', rule);
    for (const finding of entries) {
      lines.push(`- [${finding.severity}] ${finding.title} — ${finding.location ?? 'page'} — ${finding.recommendation ?? finding.description}`);
    }
  }
  lines.push('', 'Limitations', ...result.limitations.map((limitation) => `- ${limitation}`));
  return lines.join('\n');
}

function helpText(): string {
  return [
    'Usage: yogi-audit <url> [options]',
    '',
    'Options:',
    '  --site                 Crawl the site instead of one page.',
    '  --browser              Add rendered browser and accessibility checks.',
    '  --category <names>     Comma-separated audit categories.',
    '  --format <format>      Output text, md, or json.',
    '  --max-pages <number>   Maximum pages to crawl, from 1 to 1000.',
    '  --fail-on <severity>   Exit 1 at low, medium, high, or critical.',
    '  --output <file>        Write the report to a file.',
    '  --help                 Show this help.',
    '  --version              Show the package version.',
    '',
    `Categories: ${categories.join(', ')}`,
    'Exit codes: 0 success, 1 when --fail-on is reached, 2 for invalid input or audit failure.',
  ].join('\n');
}

export async function runCli(
  argv: readonly string[],
  streams: { stdout?: NodeJS.WritableStream; stderr?: NodeJS.WritableStream; transport?: HttpTransport; dnsLookup?: DnsLookup } = {},
): Promise<number> {
  const stdout = streams.stdout ?? process.stdout;
  const stderr = streams.stderr ?? process.stderr;
  const controller = new AbortController();
  const abort = (): void => controller.abort();
  process.once('SIGINT', abort);
  try {
    const parsed = parseArguments(argv);
    if (parsed.values.help) {
      stdout.write(`${helpText()}\n`);
      return 0;
    }
    if (parsed.values.version) {
      stdout.write(`${__PACKAGE_VERSION__}\n`);
      return 0;
    }
    if (!parsed.positionals[0]) {
      throw new Error('Usage: yogi-audit <url>');
    }
    const url = normalizeUrl(parsed.positionals[0]);
    if (!['text', 'md', 'json'].includes(parsed.values.format)) {
      throw new Error('Invalid --format. Use text, md or json.');
    }
    const maxPages = Number(parsed.values['max-pages']);
    if (!Number.isInteger(maxPages) || maxPages < 1 || maxPages > 1000) {
      throw new Error('Invalid --max-pages. Use a whole number from 1 to 1000.');
    }
    const requested = parsed.values.category?.split(',').filter(Boolean) ?? [];
    if (requested.some((category: string) => !categories.includes(category as AuditCategory))) {
      throw new Error(`Invalid --category. Use: ${categories.join(', ')}.`);
    }
    const failOn = parsed.values['fail-on'];
    if (failOn !== undefined && !(failOn in severityRank)) {
      throw new Error('Invalid --fail-on. Use low, medium, high or critical.');
    }
    const result = await auditSite(url, {
      site: parsed.values.site,
      browser: parsed.values.browser,
      maxPages,
      categories: requested as AuditCategory[],
      signal: controller.signal,
      transport: streams.transport,
      dnsLookup: streams.dnsLookup,
      onProgress: (event) => stderr.write(`${progressLine(event)}\n`),
    });
    const output = parsed.values.format === 'json'
      ? JSON.stringify({ ...JSON.parse(renderJsonReport(result.report)), limitations: result.limitations, pagesAudited: result.pagesAudited }, null, 2)
      : parsed.values.format === 'md'
        ? `${renderMarkdownReport(result.report)}\n\n## Limitations\n${result.limitations.map((limitation) => `- ${limitation}`).join('\n')}`
        : textReport(result, url);
    if (parsed.values.output) {
      await writeFile(parsed.values.output, output);
    } else {
      stdout.write(`${output}\n`);
    }
    return failOn && result.report.findings.some((finding) => (severityRank[finding.severity] ?? 0) >= severityRank[failOn]) ? 1 : 0;
  } catch (error) {
    stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return 2;
  } finally {
    process.removeListener('SIGINT', abort);
  }
}
