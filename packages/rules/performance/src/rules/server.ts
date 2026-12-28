import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import {
  MANUAL_NOTE,
  formatMs,
  measurementEvidence,
  metricEvidence,
  referenceEvidence,
  textEvidence,
} from '../evidence.js';

/** Rule 1: slow Time To First Byte (HTTP evidence). */
export function createSlowServerResponseRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.slow-server-response',
    title: 'Slow server response time',
    description: 'Time to first byte above the configured threshold delays every other metric.',
    category: 'performance',
    defaultSeverity: 'medium',
    tags: ['performance', 'server', 'http'],
    evaluate(context) {
      const data = getPerformanceData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const ttfb = page.server?.ttfbMs;
        if (ttfb === undefined || ttfb === null || ttfb <= config.serverResponseMs) {
          continue;
        }
        findings.push({
          title: 'Server response time is slow',
          description: `${page.url} took ${formatMs(ttfb)} to first byte, above the configured ${formatMs(config.serverResponseMs)}.`,
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...measurementEvidence(
              'http',
              page.context?.device,
              page.context?.viewport,
              page.context?.conditions,
              page.context?.capturedAt,
            ),
            metricEvidence('Time to first byte', formatMs(ttfb)),
            metricEvidence('Configured threshold', formatMs(config.serverResponseMs)),
            ...(page.server?.statusCode !== undefined && page.server?.statusCode !== null
              ? [metricEvidence('HTTP status', String(page.server.statusCode))]
              : []),
          ],
          recommendation: `Investigate server processing, database queries and CDN configuration. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 5: excessive redirect overhead (latency, not chain structure). */
export function createRedirectOverheadRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.redirect-overhead',
    title: 'Excessive redirect overhead',
    description: 'Redirects add latency before the first byte. Chain structure is audited separately by technical SEO.',
    category: 'performance',
    defaultSeverity: 'medium',
    tags: ['performance', 'redirects'],
    evaluate(context) {
      const data = getPerformanceData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const redirect = page.redirect;
        if (redirect === undefined || redirect === null) {
          continue;
        }
        const chain = redirect.chain ?? [];
        const hops = chain.length;
        const measuredDuration = chain.reduce(
          (total, hop) => total + (hop.durationMs ?? 0),
          0,
        );
        const duration = redirect.totalDurationMs ?? (measuredDuration > 0 ? measuredDuration : undefined);
        const slow = duration !== undefined && duration > config.redirectOverheadMs;
        const tooMany = hops > config.maxRedirectHops;
        if (!slow && !tooMany) {
          continue;
        }
        findings.push({
          title: 'Redirects add excessive overhead',
          description: `${page.url} goes through ${hops} redirect(s)${duration !== undefined ? ` costing ${formatMs(duration)}` : ''}, slowing down the first request.`,
          severity: slow ? 'medium' : 'low',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...measurementEvidence(
              'http',
              page.context?.device,
              page.context?.viewport,
              page.context?.conditions,
              page.context?.capturedAt,
            ),
            metricEvidence('Redirect hops', String(hops)),
            metricEvidence('Configured max hops', String(config.maxRedirectHops)),
            ...(duration !== undefined
              ? [metricEvidence('Redirect duration', formatMs(duration)), metricEvidence('Configured max duration', formatMs(config.redirectOverheadMs))]
              : []),
            ...(chain.length > 0 ? [textEvidence('Chain', chain.map((hop) => hop.url).join(' → '))] : []),
          ],
          recommendation: `Remove unnecessary hops and point links straight at the final URL. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}
