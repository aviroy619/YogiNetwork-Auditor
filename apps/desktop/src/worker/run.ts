import { auditSite, type HttpTransport, type DnsLookup } from '@yoginetwork/auditor';
import { categoryOf } from '../shared/issues.js';
import type { AuditCategory, AuditedPage, AuditOutcome, AuditSettings, Finding, PassedCheck, Progress } from '../shared/types.js';

export interface RunOptions {
  signal: AbortSignal;
  onProgress: (progress: Progress) => void;
  transport?: HttpTransport;
  dnsLookup?: DnsLookup;
}

interface PageEvent {
  type: 'page';
  page: { url: string; finalUrl: string; status: string; statusCode?: number | null; ttfbMs?: number | null; error?: string | null };
  crawled: number;
  queued: number;
}

interface RuleResult {
  ruleId: string;
  ruleTitle: string;
  category: AuditCategory;
  skipped: boolean;
  status: string;
  findings: unknown[];
}

const PAGE_ERRORS: Readonly<Record<string, string>> = {
  'robots-disallowed': 'Blocked by robots.txt',
  cancelled: 'Cancelled',
  'rate-limited': 'Too many requests',
};

/** Notes about how the browser step works, not about anything missing from this audit. */
const BROWSER_NOTES = /^(?:Selected pages only:|Site-wide crawl coverage,|Private, loopback)/;

const CONTENT_RULES = /^(?:technical-seo\.(?:missing|empty|short|long|multiple|duplicate|thin|broken-heading)|schema\.|conversion\.|performance\.)/;

/** Command line wording from the shared engine, in words that fit this app. */
export function plainLimitation(text: string): string {
  return text
    .replace(/Use --browser\.?/g, 'Turn on browser checks to include them.')
    .replace(/Raise --max-pages to audit them\.?/g, 'Raise the page limit to check them.')
    .replace(/; 0 other pages were left out/g, '')
    .replace(/\b1 other pages were\b/g, '1 other page was')
    .replace(/\b1 business pages\b/g, '1 business page');
}

/** Explains why a website could not be read, without exposing internal error text. */
export function plainError(message: string): string {
  if (/ENOTFOUND|EAI_AGAIN|dns/i.test(message)) return 'This website could not be found. Check the address and your internet connection.';
  if (/certificate|SSL|TLS/i.test(message)) return 'This website has a problem with its security certificate, so it could not be read safely.';
  if (/robots-disallowed/.test(message)) return 'This website’s robots.txt asks tools like this one not to read the page.';
  if (/timeout|timed out/i.test(message)) return 'The website took too long to answer. Try again in a few minutes.';
  if (/ECONNREFUSED|ECONNRESET|EHOSTUNREACH/i.test(message)) return 'The website refused the connection. Try again in a few minutes.';
  if (/blocked|private/i.test(message)) return 'This address is on a private network, or the website redirects somewhere that cannot be audited.';
  const code = /http-(\d{3})/.exec(message)?.[1];
  if (code === '401' || code === '403' || /rate-limited/.test(message)) return 'The website is turning automated tools away, so its pages could not be read. If it is your website, allow this computer in its firewall or bot protection.';
  if (code === '404') return 'There is no page at this address. Check the spelling.';
  if (code !== undefined) return `The website answered with error ${code}, so there was nothing to check.`;
  if (/^Crawl failed/.test(message)) return 'The website could not be read. Check the address and try again.';
  return message;
}

export async function runAudit(settings: AuditSettings, options: RunOptions): Promise<AuditOutcome> {
  const pages: AuditedPage[] = [];
  const finalUrls = new Map<string, string>();
  const limit = settings.scope === 'page' ? 1 : settings.maxPages;
  const result = await auditSite(settings.url, {
    site: settings.scope === 'site',
    maxPages: limit,
    categories: settings.categories,
    browser: settings.browser,
    signal: options.signal,
    ...(options.transport === undefined ? {} : { transport: options.transport }),
    ...(options.dnsLookup === undefined ? {} : { dnsLookup: options.dnsLookup }),
    onProgress: (raw) => {
      const event = raw as Omit<Partial<PageEvent>, 'type'> & { type: string };
      if (event.type === 'complete') {
        options.onProgress({ phase: settings.browser ? 'browser' : 'checking', done: pages.length, total: pages.length, url: settings.url });
        return;
      }
      if (event.type !== 'page' || event.page === undefined) return;
      const { page } = event;
      const ok = page.status === 'ok' || page.status === 'redirected';
      const url = ok ? page.finalUrl : page.url;
      finalUrls.set(page.url, url);
      if (!pages.some((existing) => existing.url === url)) {
        pages.push({
          url,
          ok,
          statusCode: page.statusCode ?? null,
          ttfbMs: page.ttfbMs ?? null,
          error: ok ? null : PAGE_ERRORS[page.error ?? ''] ?? 'Could not be read',
        });
      }
      options.onProgress({ phase: 'reading', done: pages.length, total: Math.min(limit, pages.length + (event.queued ?? 0)), url });
    },
  });

  // Findings may name the address before a redirect; use the page people actually land on.
  const findings = (result.report.findings as unknown as Finding[]).map((finding) => {
    const target = finding.location === undefined ? undefined : finalUrls.get(finding.location);
    return target === undefined || target === finding.location ? finding : { ...finding, location: target };
  }).filter((finding) => {
    // An error page's own title or text is not worth fixing. The error itself is.
    const failed = pages.some((page) => !page.ok && page.url === finding.location);
    return !failed || !CONTENT_RULES.test(finding.ruleId);
  });
  const passed: PassedCheck[] = ((result.report.results ?? []) as RuleResult[])
    .filter((rule) => !rule.skipped && rule.status !== 'error' && rule.findings.length === 0)
    .map((rule) => ({ ruleId: rule.ruleId, title: rule.ruleTitle, category: categoryOf(rule) }));
  return {
    findings,
    passed,
    pages,
    limitations: result.limitations.filter((text) => !BROWSER_NOTES.test(text)).map(plainLimitation),
    consistency: result.businessConsistency ?? null,
  };
}
