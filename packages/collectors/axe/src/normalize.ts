import type {
  AxeCheckEvidence,
  AxeImpact,
  AxeNodeEvidence,
  AxeResultEvidence,
  AxeResultsEvidence,
} from '@yoginetwork/rules-accessibility';
import {
  AXE_DISCLAIMER,
  EMPTY_AXE_COUNTS,
  type AxeCollectionCounts,
  type AxeCollectionOptions,
  type AxeCollectionResult,
} from './types.js';

const IMPACTS: readonly AxeImpact[] = ['minor', 'moderate', 'serious', 'critical'];
const MAX_HTML_CHARS = 500;
const MAX_TEXT_CHARS = 500;
const DEFAULT_MAX_RESULTS = 200;
const DEFAULT_MAX_NODES = 50;
const BUCKETS = ['violations', 'passes', 'incomplete', 'inapplicable'] as const;

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown, max = MAX_TEXT_CHARS): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

function impactOf(value: unknown): AxeImpact | null {
  return IMPACTS.find((impact) => impact === value) ?? null;
}

function stringsOf(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

/** axe targets are a selector string, or an array for frames/shadow DOM; keep each as a readable string. */
function targetOf(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.map((entry: unknown) => (Array.isArray(entry)
    ? entry.map((part: unknown) => String(part)).join(' ↳ ')
    : String(entry)));
}

function checksOf(value: unknown): AxeCheckEvidence[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const checks: AxeCheckEvidence[] = [];
  for (const entry of value) {
    const record = asRecord(entry);
    if (record !== null) {
      checks.push({ id: text(record['id']), message: text(record['message']), data: asRecord(record['data']) });
    }
  }
  return checks;
}

function nodeOf(value: unknown, includeHtml: boolean): AxeNodeEvidence | null {
  const record = asRecord(value);
  if (record === null) {
    return null;
  }
  const target = targetOf(record['target']);
  if (target.length === 0) {
    return null;
  }
  const node: AxeNodeEvidence = {
    target,
    failureSummary: text(record['failureSummary']),
    impact: impactOf(record['impact']),
    any: checksOf(record['any']),
    all: checksOf(record['all']),
    none: checksOf(record['none']),
  };
  if (includeHtml) {
    node.html = text(record['html'], MAX_HTML_CHARS);
  }
  return node;
}

interface BucketOutcome {
  results: AxeResultEvidence[];
  total: number;
  truncatedResults: number;
  truncatedNodes: number;
}

function bucketOf(
  raw: unknown,
  includeHtml: boolean,
  maxResults: number,
  maxNodes: number,
): BucketOutcome {
  const entries = Array.isArray(raw) ? raw : [];
  const results: AxeResultEvidence[] = [];
  let truncatedNodes = 0;
  for (const entry of entries.slice(0, maxResults)) {
    const record = asRecord(entry);
    const id = text(record?.['id'], 200);
    if (record === null || id === null) {
      continue;
    }
    const rawNodes = Array.isArray(record['nodes']) ? record['nodes'] : [];
    const keptNodes = rawNodes.slice(0, maxNodes);
    truncatedNodes += rawNodes.length - keptNodes.length;
    const nodes = keptNodes
      .map((node: unknown) => nodeOf(node, includeHtml))
      .filter((node): node is AxeNodeEvidence => node !== null);
    results.push({
      id,
      impact: impactOf(record['impact']),
      description: text(record['description']),
      help: text(record['help']),
      helpUrl: text(record['helpUrl'], 500),
      tags: stringsOf(record['tags']),
      nodes,
    });
  }
  return {
    results,
    total: entries.length,
    truncatedResults: Math.max(0, entries.length - Math.min(entries.length, maxResults)),
    truncatedNodes,
  };
}

/**
 * Normalizes a raw axe-core run result (`axe.run`) into evidence.
 * Pure and browser-safe: no axe import, so Chrome extensions can call it with
 * the payload returned by their own axe run.
 */
export function normalizeAxeResults(raw: unknown, options: AxeCollectionOptions = {}): AxeCollectionResult {
  const payload = asRecord(raw);
  if (payload === null) {
    throw new Error('axe-core returned an unexpected payload.');
  }
  const includeHtml = options.includeHtml !== false;
  const maxResults = Math.max(1, options.maxResultsPerBucket ?? DEFAULT_MAX_RESULTS);
  const maxNodes = Math.max(1, options.maxNodesPerResult ?? DEFAULT_MAX_NODES);

  const outcomes = BUCKETS.map((bucket) => ({
    bucket,
    outcome: bucketOf(payload[bucket], includeHtml, maxResults, maxNodes),
  }));
  const byBucket = (name: (typeof BUCKETS)[number]): BucketOutcome => {
    const found = outcomes.find((entry) => entry.bucket === name);
    return found?.outcome ?? { results: [], total: 0, truncatedResults: 0, truncatedNodes: 0 };
  };

  const counts: AxeCollectionCounts = {
    ...EMPTY_AXE_COUNTS,
    violations: byBucket('violations').total,
    passes: byBucket('passes').total,
    incomplete: byBucket('incomplete').total,
    inapplicable: byBucket('inapplicable').total,
    truncatedResults: outcomes.reduce((sum, entry) => sum + entry.outcome.truncatedResults, 0),
    truncatedNodes: outcomes.reduce((sum, entry) => sum + entry.outcome.truncatedNodes, 0),
  };

  const engine = asRecord(payload['testEngine']);
  const results: AxeResultsEvidence = {
    violations: byBucket('violations').results,
    passes: byBucket('passes').results,
    incomplete: byBucket('incomplete').results,
    inapplicable: byBucket('inapplicable').results,
    testEngine: { name: text(engine?.['name']), version: text(engine?.['version']) },
    url: text(payload['url'], 2000),
    timestamp: text(payload['timestamp']),
  };

  const wcagTags = new Set<string>();
  for (const result of results.violations ?? []) {
    for (const tag of result.tags ?? []) {
      if (/^wcag/.test(tag)) {
        wcagTags.add(tag);
      }
    }
  }

  return {
    status: 'completed',
    results,
    counts,
    violationWcagTags: [...wcagTags].sort(),
    disclaimer: AXE_DISCLAIMER,
  };
}
