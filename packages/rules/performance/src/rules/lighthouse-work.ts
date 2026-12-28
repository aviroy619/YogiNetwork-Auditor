import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import { auditFor, auditItems, itemsToEvidence } from './lighthouse.js';
import {
  MANUAL_NOTE,
  formatMs,
  lighthouseEvidence,
  metricEvidence,
  referenceEvidence,
  textEvidence,
} from '../evidence.js';

/** Rule 24: excessive main-thread work (Lighthouse diagnostic). */
export function createMainThreadWorkRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.main-thread-work',
    title: 'Excessive main-thread work',
    description: 'Lighthouse measures how long the main thread is busy during load.',
    category: 'performance',
    defaultSeverity: 'medium',
    tags: ['performance', 'lighthouse', 'javascript'],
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
        const value = auditFor(page, 'mainthread-work-breakdown')?.numericValue;
        if (value === undefined || value === null || value <= config.mainThreadWorkMs) {
          continue;
        }
        findings.push({
          title: 'Main thread is busy for too long',
          description: `Lighthouse measured ${formatMs(value)} of main-thread work on ${page.url}, above the configured ${formatMs(config.mainThreadWorkMs)}.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...lighthouseEvidence(page),
            metricEvidence('Main-thread work', formatMs(value)),
            metricEvidence('Configured threshold', formatMs(config.mainThreadWorkMs)),
          ],
          recommendation: `Reduce JavaScript boot-up cost and split long tasks. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 25: too many long JavaScript tasks (Lighthouse diagnostic). */
export function createLongTasksRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.long-tasks',
    title: 'Long JavaScript tasks',
    description: 'Lighthouse reports tasks longer than 50ms that block interaction.',
    category: 'performance',
    defaultSeverity: 'medium',
    tags: ['performance', 'lighthouse', 'javascript'],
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
        const items = auditItems(auditFor(page, 'long-tasks'));
        const durations = items
          .map((item) => item.duration)
          .filter((duration): duration is number => typeof duration === 'number' && duration > 50);
        if (durations.length <= config.maxLongTaskCount) {
          continue;
        }
        const total = durations.reduce((sum, duration) => sum + duration, 0);
        findings.push({
          title: 'Many long JavaScript tasks',
          description: `Lighthouse found ${durations.length} long task(s) on ${page.url}, above the configured ${config.maxLongTaskCount}, totalling ${formatMs(total)}.`,
          classification: 'heuristic',
          confidence: 'high',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...lighthouseEvidence(page),
            metricEvidence('Long tasks', String(durations.length)),
            metricEvidence('Total duration', formatMs(total)),
            metricEvidence('Configured maximum', String(config.maxLongTaskCount)),
            textEvidence('Tasks', itemsToEvidence(items)),
          ],
          recommendation: `Break up long tasks and yield to the main thread. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}
