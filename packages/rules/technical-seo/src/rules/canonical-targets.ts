import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTechnicalSeoData } from '../input.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 23: canonical points to a URL the collector saw fail. */
export const canonicalToFailedUrlRule: AuditRule = {
  id: 'technical-seo.canonical-to-failed-url',
  title: 'Canonical points to a failed URL',
  description: 'A canonical URL must resolve successfully.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'canonical'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const target = page.canonicalTarget;
      if (target === undefined || target === null) {
        continue;
      }
      const statusCode = target.statusCode;
      if (statusCode === undefined || statusCode === null || statusCode < 400) {
        continue;
      }
      const targetUrl = target.url ?? page.canonical ?? '(unknown)';
      findings.push({
        title: 'Canonical target returns an error',
        description: `${page.url} canonicalises to ${targetUrl}, which returned HTTP ${statusCode}.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Canonical target', targetUrl),
          metricEvidence('HTTP status', String(statusCode)),
        ],
        recommendation: `Point the canonical to a working URL or remove it until the target is available. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 24: canonical points to a page that is noindexed. */
export const canonicalToNoindexRule: AuditRule = {
  id: 'technical-seo.canonical-to-noindex',
  title: 'Canonical points to a noindex page',
  description: 'Canonical and noindex signals must not contradict each other.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'canonical', 'indexability'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      const target = page.canonicalTarget;
      if (target === undefined || target === null || target.noindex !== true) {
        continue;
      }
      const targetUrl = target.url ?? page.canonical ?? '(unknown)';
      findings.push({
        title: 'Canonical target is noindexed',
        description: `${page.url} canonicalises to ${targetUrl}, but that URL is marked noindex, so the consolidation is ignored.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Canonical target', targetUrl),
          textEvidence('Target indexing', 'noindex'),
        ],
        recommendation: `Remove the noindex from the canonical target or pick another canonical URL. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
