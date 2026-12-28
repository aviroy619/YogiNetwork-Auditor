import {
  AUDIT_CATEGORIES,
  AUDIT_CATEGORY_LABELS,
  SEVERITIES,
  SEVERITY_ORDER,
  type AuditCategory,
  type AuditReport,
  type Finding,
  type FindingEvidence,
  type Severity,
} from '@yoginetwork/contracts';

export const REPORT_DISCLAIMER =
  'Findings describe issues in the collected evidence. This report does not modify the audited website. ' +
  'Heuristic findings need human review before any change is made.';

const MARKDOWN_SPECIALS = /[\\`*_[\]<>|]/g;

/** Escapes Markdown control characters in user-derived text and flattens line breaks. */
export function escapeInline(text: string): string {
  return text.replace(/\r\n|\r|\n/g, ' ').replace(MARKDOWN_SPECIALS, (char) => `\\${char}`);
}

/** Escapes text that may span several lines, keeping the line breaks. */
function escapeBlock(text: string): string {
  return text
    .split(/\r\n|\r|\n/)
    .map((line) => line.replace(MARKDOWN_SPECIALS, (char) => `\\${char}`))
    .join('\n');
}

function countSeverities(findings: readonly Finding[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const finding of findings) {
    counts[finding.severity] += 1;
  }
  return counts;
}

function sortBySeverity(findings: readonly Finding[]): Finding[] {
  return [...findings].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]);
}

function renderEvidence(evidence: FindingEvidence): string {
  const label = escapeInline(evidence.label ?? evidence.type);
  const selector = evidence.selector !== undefined ? ` (selector: ${escapeInline(evidence.selector)})` : '';
  const value = evidence.value !== undefined ? `: ${escapeInline(evidence.value)}` : '';
  const detail = evidence.detail !== undefined ? ` — ${escapeInline(evidence.detail)}` : '';
  return `- **${label}**${selector}${value}${detail}`;
}

function renderFinding(finding: Finding, number: number): string[] {
  const lines: string[] = [];
  lines.push(`### ${number}. ${escapeInline(finding.title)} [${finding.severity.toUpperCase()}]`);
  lines.push('');
  lines.push(`- Rule: ${escapeInline(finding.ruleId)}`);
  lines.push(`- Classification: ${finding.classification} (confidence: ${finding.confidence})`);
  if (finding.location !== undefined) {
    lines.push(`- Location: ${escapeInline(finding.location)}`);
  }
  lines.push('');
  lines.push(escapeBlock(finding.description));
  if (finding.recommendation !== undefined) {
    lines.push('');
    lines.push(`**Recommendation:** ${escapeBlock(finding.recommendation)}`);
  }
  if (finding.evidence.length > 0) {
    lines.push('');
    lines.push('Evidence:');
    for (const item of finding.evidence) {
      lines.push(renderEvidence(item));
    }
  }
  lines.push('');
  return lines;
}

function renderCategory(category: AuditCategory, findings: readonly Finding[], startNumber: number): { lines: string[]; next: number } {
  const lines: string[] = [];
  lines.push(`## ${AUDIT_CATEGORY_LABELS[category]}`);
  lines.push('');
  const ordered = sortBySeverity(findings.filter((finding) => finding.category === category));
  if (ordered.length === 0) {
    lines.push('No findings.');
    lines.push('');
    return { lines, next: startNumber };
  }
  let number = startNumber;
  for (const finding of ordered) {
    lines.push(...renderFinding(finding, number));
    number += 1;
  }
  return { lines, next: number };
}

/**
 * Renders an audit report as Markdown. Pure: returns a string and performs no I/O.
 * All user-derived text is escaped so it cannot inject Markdown structure.
 */
export function renderMarkdownReport(report: AuditReport): string {
  const lines: string[] = [];
  const counts = countSeverities(report.findings);

  lines.push(`# Audit report: ${escapeInline(report.target.url)}`);
  lines.push('');
  if (report.target.finalUrl !== undefined && report.target.finalUrl !== report.target.url) {
    lines.push(`- Final URL: ${escapeInline(report.target.finalUrl)}`);
  }
  lines.push(`- Started: ${escapeInline(report.startedAt)}`);
  lines.push(`- Finished: ${escapeInline(report.finishedAt)}`);
  lines.push(`- Duration: ${report.durationMs} ms`);
  lines.push('');

  lines.push('## Summary');
  lines.push('');
  lines.push('| Severity | Findings |');
  lines.push('| --- | ---: |');
  for (const severity of SEVERITIES) {
    lines.push(`| ${severity} | ${counts[severity]} |`);
  }
  lines.push('');
  lines.push(`Total findings: ${report.summary.totalFindings}.`);
  lines.push(
    `Rules: ${report.summary.rulesRegistered} registered, ${report.summary.rulesExecuted} executed, ` +
      `${report.summary.rulesErrored} errored, ${report.summary.rulesSkipped} skipped.`,
  );
  lines.push('');
  lines.push(REPORT_DISCLAIMER);
  lines.push('');

  let number = 1;
  for (const category of AUDIT_CATEGORIES) {
    const rendered = renderCategory(category, report.findings, number);
    lines.push(...rendered.lines);
    number = rendered.next;
  }

  const errored = report.results.filter((result) => result.status === 'error');
  if (errored.length > 0) {
    lines.push('## Rule errors');
    lines.push('');
    for (const result of errored) {
      const message = result.error?.message ?? 'Unknown error';
      lines.push(`- ${escapeInline(result.ruleId)}: ${escapeInline(message)}`);
    }
    lines.push('');
  }

  return `${lines.join('\n')}\n`;
}
