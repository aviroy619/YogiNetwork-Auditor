import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import {
  MANUAL_NOTE,
  lighthouseEvidence,
  metricEvidence,
  referenceEvidence,
} from '../evidence.js';

/** Rule 19: low Lighthouse performance category score. */
export function createLowLighthouseScoreRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.low-lighthouse-score',
    title: 'Low Lighthouse performance score',
    description: 'The locally executed Lighthouse report scores performance below the configured threshold.',
    category: 'performance',
    defaultSeverity: 'medium',
    tags: ['performance', 'lighthouse'],
    evaluate(context) {
      const data = getPerformanceData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const score = page.lighthouse?.performanceScore;
        if (score === undefined || score === null || score >= config.lighthouseScore) {
          continue;
        }
        findings.push({
          title: 'Lighthouse performance score is low',
          description: `${page.url} scored ${Math.round(score * 100)}/100 in the Lighthouse performance category, below the configured ${Math.round(config.lighthouseScore * 100)}.`,
          severity: score < 0.5 ? 'high' : 'medium',
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            ...lighthouseEvidence(page),
            metricEvidence('Lighthouse score', `${Math.round(score * 100)}/100`),
            metricEvidence('Configured threshold', `${Math.round(config.lighthouseScore * 100)}/100`),
          ],
          recommendation: `Work through the Lighthouse opportunities reported for this page. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 20: poor INP, only from valid real-user interaction measurements. */
export function createPoorInpRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.poor-inp',
    title: 'Poor Interaction to Next Paint',
    description: 'INP is a real-user metric; it is only evaluated when enough interaction samples exist.',
    category: 'performance',
    defaultSeverity: 'medium',
    tags: ['performance', 'metrics', 'field'],
    evaluate(context) {
      const data = getPerformanceData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const field = page.field;
        if (field === undefined || field === null) {
          continue;
        }
        const inp = field.inpP75Ms;
        const samples = field.inpSamples;
        // Without enough valid interaction samples the p75 is not a measurement.
        if (inp === undefined || inp === null || samples === undefined || samples === null) {
          continue;
        }
        if (samples < config.minInpSamples || inp <= config.inpMs) {
          continue;
        }
        findings.push({
          title: 'Poor Interaction to Next Paint (field data)',
          description: `${page.url} shows a field INP p75 of ${Math.round(inp)} ms from ${samples} interactions, above the configured ${config.inpMs} ms.`,
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Measurement source', 'field (real-user)'),
            ...(field.device !== undefined && field.device !== null
              ? [metricEvidence('Device', field.device)]
              : []),
            ...(field.conditions !== undefined && field.conditions !== null && field.conditions !== ''
              ? [metricEvidence('Conditions', field.conditions)]
              : []),
            metricEvidence('INP p75', `${Math.round(inp)} ms`),
            metricEvidence('Interaction samples', String(samples)),
            metricEvidence('Configured threshold', `${config.inpMs} ms`),
            metricEvidence('Data type', 'field/real-user measurement'),
          ],
          recommendation: `Reduce event-handler cost on frequently used interactions. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}
