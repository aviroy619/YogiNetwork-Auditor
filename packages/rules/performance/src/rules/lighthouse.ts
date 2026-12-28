import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import type {
  LighthouseAuditEvidence,
  LighthouseAuditItem,
  PagePerformanceEvidence,
} from '../types.js';
import { findAudit } from '../resource-helpers.js';
import {
  MANUAL_NOTE,
  formatBytes,
  formatMs,
  lighthouseEvidence,
  metricEvidence,
  referenceEvidence,
  textEvidence,
} from '../evidence.js';

export function auditFor(
  page: PagePerformanceEvidence,
  auditId: string,
): LighthouseAuditEvidence | undefined {
  return findAudit(page.lighthouse, auditId);
}

export function auditItems(
  audit: LighthouseAuditEvidence | undefined,
): readonly LighthouseAuditItem[] {
  return audit?.details?.items ?? [];
}

export function auditFailed(audit: LighthouseAuditEvidence | undefined): boolean {
  return audit !== undefined
    && audit.score !== undefined
    && audit.score !== null
    && audit.score < 1;
}

export function itemsToEvidence(items: readonly LighthouseAuditItem[], max = 5): string {
  const labels = items
    .map((item) => item.url ?? item.node?.selector ?? item.label)
    .filter((value): value is string => typeof value === 'string' && value !== '');
  return labels.slice(0, max).join(', ') + (labels.length > max ? ', …' : '');
}

/** Rule 21: render-blocking resources reported by Lighthouse. */
export const renderBlockingRule: AuditRule = {
  id: 'performance.render-blocking-resources',
  title: 'Render-blocking resources',
  description: 'Lighthouse reports resources that block first paint.',
  category: 'performance',
  defaultSeverity: 'medium',
  tags: ['performance', 'lighthouse', 'rendering'],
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
      const items = auditItems(auditFor(page, 'render-blocking-resources'));
      if (items.length === 0) {
        continue;
      }
      const wastedMs = items.reduce((total, item) => total + (item.wastedMs ?? 0), 0);
      findings.push({
        title: 'Render-blocking resources delay first paint',
        description: `Lighthouse found ${items.length} render-blocking resource(s) on ${page.url}${wastedMs > 0 ? ` costing about ${formatMs(wastedMs)}` : ''}.`,
        classification: 'heuristic',
        confidence: 'high',
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          ...lighthouseEvidence(page),
          metricEvidence('Blocking resources', String(items.length)),
          ...(wastedMs > 0 ? [metricEvidence('Estimated delay', formatMs(wastedMs))] : []),
          textEvidence('Resources', itemsToEvidence(items)),
        ],
        recommendation: `Defer or inline non-critical CSS/JS as Lighthouse suggests. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

function createUnusedRule(
  config: PerformanceConfig,
  spec: { id: string; title: string; auditId: string; label: string; tags: string[] },
): AuditRule {
  return {
    id: spec.id,
    title: spec.title,
    description: 'Lighthouse estimates bytes that are downloaded but not used.',
    category: 'performance',
    defaultSeverity: 'low',
    tags: spec.tags,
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
        const items = auditItems(auditFor(page, spec.auditId))
          .filter((item) => (item.wastedBytes ?? 0) > 0);
        const wasted = items.reduce((total, item) => total + (item.wastedBytes ?? 0), 0);
        if (wasted < config.minWastedBytes) {
          continue;
        }
        findings.push({
          title: spec.title,
          description: `Lighthouse estimates ${formatBytes(wasted)} of unused ${spec.label} on ${page.url}.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...lighthouseEvidence(page),
            metricEvidence('Estimated unused bytes', formatBytes(wasted)),
            metricEvidence('Reported threshold', formatBytes(config.minWastedBytes)),
            textEvidence('Resources', itemsToEvidence(items)),
          ],
          recommendation: `Remove or split unused ${spec.label} as evidenced by the Lighthouse report. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 22: unused JavaScript reported by Lighthouse. */
export function createUnusedJavaScriptRule(config: PerformanceConfig): AuditRule {
  return createUnusedRule(config, {
    id: 'performance.unused-javascript',
    title: 'Unused JavaScript',
    auditId: 'unused-javascript',
    label: 'JavaScript',
    tags: ['performance', 'lighthouse', 'javascript'],
  });
}

/** Rule 23: unused CSS reported by Lighthouse. */
export function createUnusedCssRule(config: PerformanceConfig): AuditRule {
  return createUnusedRule(config, {
    id: 'performance.unused-css',
    title: 'Unused CSS',
    auditId: 'unused-css-rules',
    label: 'CSS',
    tags: ['performance', 'lighthouse', 'css'],
  });
}
