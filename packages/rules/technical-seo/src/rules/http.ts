import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTechnicalSeoData } from '../input.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 34: HTTP 4xx responses on audited URLs. */
export const httpClientErrorRule: AuditRule = {
  id: 'technical-seo.http-4xx',
  title: 'HTTP 4xx error',
  description: 'Audited URLs must not return client errors.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'http'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const status = page.statusCode;
      if (status === undefined || status === null || status < 400 || status >= 500) {
        continue;
      }
      findings.push({
        title: 'Page returns a client error',
        description: `${page.url} returned HTTP ${status}, so the page is not available to users or crawlers.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('HTTP status', String(status)),
        ],
        recommendation: `Fix the URL or redirect it to a relevant live page. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 35: HTTP 5xx responses on audited URLs. */
export const httpServerErrorRule: AuditRule = {
  id: 'technical-seo.http-5xx',
  title: 'HTTP 5xx error',
  description: 'Audited URLs must not return server errors.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'http'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const status = page.statusCode;
      if (status === undefined || status === null || status < 500) {
        continue;
      }
      findings.push({
        title: 'Page returns a server error',
        description: `${page.url} returned HTTP ${status}, so the page failed to load.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('HTTP status', String(status)),
        ],
        recommendation: `Investigate the server error and restore the page. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 36: soft 404 pages (heuristic). */
export const soft404Rule: AuditRule = {
  id: 'technical-seo.soft-404',
  title: 'Potential soft 404',
  description: 'Pages that respond 200 but show not-found content confuse crawlers. This is a heuristic warning.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'http'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.soft404?.isSoft404 !== true) {
        continue;
      }
      const signals = page.soft404.signals ?? [];
      findings.push({
        title: 'Page looks like a soft 404',
        description: `${page.url} returns a success status but its content looks like a not-found page.`,
        classification: 'heuristic',
        confidence: 'medium',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          ...(page.statusCode !== undefined && page.statusCode !== null
            ? [metricEvidence('HTTP status', String(page.statusCode))]
            : []),
          ...(signals.length > 0 ? [textEvidence('Signals', signals.join(', '))] : []),
        ],
        recommendation: `Return a real 404/410 status for missing content, or restore the page. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
