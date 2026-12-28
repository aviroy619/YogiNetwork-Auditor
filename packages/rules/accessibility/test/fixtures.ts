import type { AuditReport, AuditRule, Finding } from '@yoginetwork/contracts';
import { AuditEngine } from '@yoginetwork/core';
import type {
  AccessibilityData,
  AccessibilityPage,
  AxeNodeEvidence,
  AxeResultEvidence,
  AxeResultsEvidence,
} from '../src/index.js';

export function node(overrides: Partial<AxeNodeEvidence> = {}): AxeNodeEvidence {
  return {
    target: ['#main > p'],
    html: '<p class="low-contrast">Readable text</p>',
    failureSummary: 'Element has insufficient colour contrast',
    ...overrides,
  };
}

export function axeResult(
  overrides: Partial<AxeResultEvidence> & { id: string },
): AxeResultEvidence {
  return {
    impact: 'serious',
    tags: ['wcag2aa', 'wcag143'],
    help: 'Ensure sufficient colour contrast',
    helpUrl: `https://dequeuniversity.com/rules/axe/4.9/${overrides.id}`,
    nodes: [node()],
    ...overrides,
  };
}

export function axeResults(partial: Partial<AxeResultsEvidence> = {}): AxeResultsEvidence {
  return {
    testEngine: { name: 'axe-core', version: '4.9.1' },
    url: 'https://acme.example/',
    timestamp: '2026-01-01T00:00:00.000Z',
    violations: [],
    passes: [],
    incomplete: [],
    inapplicable: [],
    ...partial,
  };
}

export function makePage(overrides: Partial<AccessibilityPage> = {}): AccessibilityPage {
  return {
    url: 'https://acme.example/',
    axe: axeResults(),
    document: {
      lang: 'en',
      title: 'Acme Plumbing',
      hasMainLandmark: true,
      landmarks: [{ role: 'main', selector: 'main', label: null }],
    },
    elements: [],
    keyboard: [],
    media: [],
    zoom: null,
    flashing: null,
    ...overrides,
  };
}

export function makeData(overrides: Partial<AccessibilityData> = {}): AccessibilityData {
  return { pages: [makePage()], ...overrides };
}

export async function runRule(rule: AuditRule, data: AccessibilityData): Promise<AuditReport> {
  const engine = new AuditEngine();
  engine.register(rule);
  return engine.run({ target: { url: 'https://acme.example/' }, data: { accessibility: data } });
}

export async function findingsFor(rule: AuditRule, data: AccessibilityData): Promise<Finding[]> {
  return (await runRule(rule, data)).findings;
}

export const pageWithAxe = (axe: AxeResultsEvidence) =>
  makeData({ pages: [makePage({ axe })] });
