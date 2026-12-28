import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { AxeNodeEvidence, AxeResultEvidence } from './types.js';
import { getAccessibilityData } from './input.js';
import { AUTOMATED_PARTIAL_NOTE, MAX_AXE_NODES_PER_RESULT } from './config.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  htmlEvidence,
  metricEvidence,
  referenceEvidence,
  stateMetadata,
  textEvidence,
} from './evidence.js';
import {
  axeResultEvidence,
  impactSeverity,
  isBestPractice,
  type AxeRuleSpec,
} from './axe-helpers.js';

function violationFinding(
  pageUrl: string,
  spec: AxeRuleSpec,
  result: AxeResultEvidence,
  node: AxeNodeEvidence | undefined,
  index: number,
  engineVersion: string | null | undefined,
): FindingInput {
  const bestPractice = isBestPractice(result);
  const target = node?.target?.join(' ') ?? '';
  const summary = node?.failureSummary ?? result.help ?? spec.description;
  return {
    title: spec.title,
    description: `${pageUrl}: ${summary}`,
    severity: bestPractice ? 'low' : impactSeverity(result.impact ?? node?.impact),
    confidence: 'high',
    classification: bestPractice ? 'heuristic' : 'confirmed',
    key: `${pageUrl}#${result.id}-${index + 1}`,
    location: pageUrl,
    evidence: [
      referenceEvidence('Page', pageUrl),
      ...axeResultEvidence(result, spec.wcag),
      ...(engineVersion !== undefined && engineVersion !== null
        ? [textEvidence('axe engine version', engineVersion)]
        : []),
      ...(target !== '' ? [attributeEvidence('Element selector', target)] : []),
      ...htmlEvidence(node?.html),
      ...(summary !== undefined && summary !== null && summary !== ''
        ? [textEvidence('Failure summary', summary)]
        : []),
    ],
    recommendation: `${spec.recommendation} ${AUTOMATED_PARTIAL_NOTE} ${MANUAL_NOTE}`,
    metadata: stateMetadata('confirmed', {
      axeRuleId: result.id,
      axeImpact: result.impact ?? null,
      wcag: spec.wcag,
      selector: target,
      ...(spec.overlapsWith !== undefined ? { overlapsWith: spec.overlapsWith } : {}),
    }),
  };
}

function incompleteFinding(
  pageUrl: string,
  spec: AxeRuleSpec,
  result: AxeResultEvidence,
  nodeCount: number,
): FindingInput {
  const firstTarget = result.nodes?.[0]?.target?.join(' ') ?? '';
  return {
    title: `${spec.title} (manual review)`,
    description: `${pageUrl}: axe-core reported "${result.id}" as incomplete for ${nodeCount} element(s). Incomplete results are not violations and need manual verification.`,
    severity: 'low',
    confidence: 'medium',
    classification: 'heuristic',
    key: `${pageUrl}#${result.id}-manual`,
    location: pageUrl,
    evidence: [
      referenceEvidence('Page', pageUrl),
      ...axeResultEvidence(result, spec.wcag),
      metricEvidence('Elements needing review', String(nodeCount)),
      ...(firstTarget !== '' ? [attributeEvidence('First element selector', firstTarget)] : []),
      ...htmlEvidence(result.nodes?.[0]?.html),
      textEvidence('axe bucket', 'incomplete'),
    ],
    recommendation: `${spec.recommendation} Verify these elements manually; incomplete axe results are never counted as confirmed violations. ${AUTOMATED_PARTIAL_NOTE} ${MANUAL_NOTE}`,
    metadata: stateMetadata('manual-review', {
      axeRuleId: result.id,
      axeImpact: result.impact ?? null,
      wcag: spec.wcag,
      axeBucket: 'incomplete',
      ...(spec.overlapsWith !== undefined ? { overlapsWith: spec.overlapsWith } : {}),
    }),
  };
}

/** Builds a rule that maps normalized axe-core results into standardized findings. */
export function createAxeMappedRule(spec: AxeRuleSpec): AuditRule {
  return {
    id: spec.id,
    title: spec.title,
    description: spec.description,
    category: 'accessibility',
    defaultSeverity: 'medium',
    tags: ['accessibility', 'axe-core', ...spec.tags],
    evaluate(context) {
      const data = getAccessibilityData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const axe = page.axe;
        if (axe === undefined || axe === null) {
          continue;
        }
        const engineVersion = axe.testEngine?.version;
        const relevant = (bucket: readonly AxeResultEvidence[] | null | undefined): AxeResultEvidence[] =>
          (bucket ?? []).filter((result) => spec.axeRuleIds.includes(result.id));

        for (const result of relevant(axe.violations)) {
          const nodes = result.nodes ?? [];
          if (nodes.length === 0) {
            findings.push(violationFinding(page.url, spec, result, undefined, 0, engineVersion));
            continue;
          }
          nodes.slice(0, MAX_AXE_NODES_PER_RESULT).forEach((node, index) => {
            findings.push(violationFinding(page.url, spec, result, node, index, engineVersion));
          });
        }

        for (const result of relevant(axe.incomplete)) {
          const nodeCount = (result.nodes ?? []).length;
          if (nodeCount === 0) {
            continue;
          }
          findings.push(incompleteFinding(page.url, spec, result, nodeCount));
        }
      }
      return findings;
    },
  };
}
