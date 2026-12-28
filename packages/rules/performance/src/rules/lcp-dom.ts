import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import { auditFailed, auditFor, auditItems, itemsToEvidence } from './lighthouse.js';
import {
  MANUAL_NOTE,
  lighthouseEvidence,
  metricEvidence,
  referenceEvidence,
  textEvidence,
} from '../evidence.js';

/** Rule 27: delayed LCP resource discovery (Lighthouse diagnostics). */
export const delayedLcpDiscoveryRule: AuditRule = {
  id: 'performance.delayed-lcp-discovery',
  title: 'Delayed LCP resource discovery',
  description: 'Lighthouse reports when the LCP resource is loaded late or lazy-loaded.',
  category: 'performance',
  defaultSeverity: 'medium',
  tags: ['performance', 'lighthouse', 'lcp'],
  evaluate(context) {
    const data = getPerformanceData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.lighthouse === undefined || page.lighthouse === null) {
        continue;
      }
      const lazy = auditFor(page, 'lcp-lazy-loaded');
      const priority = auditFor(page, 'prioritize-lcp-image');
      const lazyFailed = auditFailed(lazy);
      const priorityFailed = auditFailed(priority) && auditItems(priority).length > 0;
      if (!lazyFailed && !priorityFailed) {
        continue;
      }
      const reasons = [
        ...(lazyFailed ? ['LCP image is lazy-loaded'] : []),
        ...(priorityFailed ? ['LCP image is not prioritised/preloaded'] : []),
      ];
      findings.push({
        title: 'LCP resource is discovered late',
        description: `Lighthouse reports on ${page.url}: ${reasons.join('; ')}.`,
        classification: 'heuristic',
        confidence: 'high',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          ...lighthouseEvidence(page),
          textEvidence('Findings', reasons.join('; ')),
          textEvidence('LCP resources', itemsToEvidence([...auditItems(lazy), ...auditItems(priority)])),
        ],
        recommendation: `Load the LCP image eagerly and preload it from the document head. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 28: excessive DOM size (Lighthouse diagnostic). */
export function createDomSizeRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.excessive-dom-size',
    title: 'Excessive DOM size',
    description: 'Lighthouse measures DOM node counts; very large documents cost style/layout time.',
    category: 'performance',
    defaultSeverity: 'low',
    tags: ['performance', 'lighthouse', 'dom'],
    evaluate(context) {
      const data = getPerformanceData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        if (page.lighthouse === undefined || page.lighthouse === null) {
          continue;
        }
        const nodes = auditFor(page, 'dom-size')?.numericValue;
        if (nodes === undefined || nodes === null || nodes <= config.domSizeNodes) {
          continue;
        }
        findings.push({
          title: 'DOM size is excessive',
          description: `Lighthouse counted ${Math.round(nodes)} DOM nodes on ${page.url}, above the configured ${config.domSizeNodes}.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...lighthouseEvidence(page),
            metricEvidence('DOM nodes', String(Math.round(nodes))),
            metricEvidence('Configured maximum', String(config.domSizeNodes)),
          ],
          recommendation: `Simplify deep or overly large component trees. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}
