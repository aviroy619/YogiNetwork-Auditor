import { AXE_DISCLAIMER } from '@yoginetwork/axe';
import { SEVERITIES, type AuditReport, type Finding, type Severity } from '@yoginetwork/contracts';
import { buildExportFiles, type ExportFile } from '../report/export.js';
import { businessImpactFor } from '../report/impact.js';
import { isManualReview } from '../report/classify.js';
import {
  RUN_AUDIT_MESSAGE,
  isAuditResponse,
  sanitizeErrorMessage,
  type AuditResponse,
} from '../shared/messages.js';

const MAX_RENDERED_FINDINGS = 50;

function appendMeta(item: HTMLElement, text: string): void {
  const line = document.createElement('div');
  line.className = 'meta';
  line.textContent = text;
  item.append(line);
}

/** One finding: title, where it is, the evidence (with selectors) and the suggested fix as text. */
function renderFinding(finding: Finding): HTMLLIElement {
  const item = document.createElement('li');
  const title = document.createElement('strong');
  title.textContent = `[${finding.severity}] ${finding.title}`;
  item.append(title);
  const impact = businessImpactFor(finding.ruleId);
  if (impact !== null) {
    const impactLine = document.createElement('div');
    impactLine.className = 'impact';
    impactLine.textContent = `Customer impact: ${impact}`;
    item.append(impactLine);
  }
  if (finding.location !== undefined) {
    appendMeta(item, `Location: ${finding.location}`);
  }
  for (const evidence of finding.evidence) {
    const parts = [evidence.label ?? evidence.type];
    if (evidence.selector !== undefined) {
      parts.push(`selector: ${evidence.selector}`);
    }
    if (evidence.value !== undefined) {
      parts.push(evidence.value);
    }
    if (evidence.detail !== undefined) {
      parts.push(evidence.detail);
    }
    appendMeta(item, parts.join(' · '));
  }
  if (finding.recommendation !== undefined) {
    const recommendation = document.createElement('div');
    recommendation.className = 'recommendation';
    recommendation.textContent = `Suggested fix (manual): ${finding.recommendation}`;
    item.append(recommendation);
  }
  return item;
}

function requiredElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing element #${id}`);
  }
  return element as T;
}

const runButton = requiredElement<HTMLButtonElement>('run');
const statusLine = requiredElement<HTMLParagraphElement>('status');
const summary = requiredElement<HTMLDivElement>('summary');
const exportsBox = requiredElement<HTMLDivElement>('exports');

async function activeTabId(): Promise<number | null> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return typeof tab?.id === 'number' ? tab.id : null;
}

/** Builds text nodes only: finding titles and URLs from the page never reach innerHTML. */
function renderReport(report: AuditReport, localBusinessApplicable: boolean): void {
  const confirmed = report.findings.filter((finding) => !isManualReview(finding));
  const manual = report.findings.filter(isManualReview);

  const heading = document.createElement('p');
  heading.textContent = `Confirmed issues: ${confirmed.length}`;
  summary.append(heading);

  const severityCounts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
  for (const finding of confirmed) {
    severityCounts[finding.severity] += 1;
  }
  const counts = document.createElement('ul');
  for (const severity of SEVERITIES) {
    const item = document.createElement('li');
    item.textContent = `${severity}: ${severityCounts[severity]}`;
    counts.append(item);
  }
  summary.append(counts);

  const manualLine = document.createElement('p');
  manualLine.textContent = `Needs manual review (not counted as issues): ${manual.length}`;
  summary.append(manualLine);

  const checksLine = document.createElement('p');
  checksLine.className = 'checks';
  checksLine.textContent = localBusinessApplicable
    ? 'Local business checks applied: business details were found on this page.'
    : 'Local business checks not applicable: no business name, address or phone was found on this page.';
  summary.append(checksLine);

  const ordered = [...confirmed, ...manual];
  if (ordered.length > 0) {
    const list = document.createElement('ol');
    list.className = 'findings';
    for (const finding of ordered.slice(0, MAX_RENDERED_FINDINGS)) {
      list.append(renderFinding(finding));
    }
    summary.append(list);
    if (ordered.length > MAX_RENDERED_FINDINGS) {
      const more = document.createElement('p');
      more.textContent = `Showing ${MAX_RENDERED_FINDINGS} of ${ordered.length}. Download the report for all findings.`;
      summary.append(more);
    }
  }

  if (report.summary.rulesErrored > 0) {
    const errors = document.createElement('p');
    errors.textContent = `${report.summary.rulesErrored} rule(s) could not run; see the exported report.`;
    summary.append(errors);
  }

  const disclaimer = document.createElement('p');
  disclaimer.className = 'disclaimer';
  disclaimer.textContent = AXE_DISCLAIMER;
  summary.append(disclaimer);

  renderExports(buildExportFiles(report));
}

function renderExports(files: { json: ExportFile; markdown: ExportFile }): void {
  for (const file of [files.json, files.markdown]) {
    const link = document.createElement('a');
    const blob = new Blob([file.content], { type: file.mimeType });
    link.href = URL.createObjectURL(blob);
    link.download = file.filename;
    link.textContent = `Download ${file.filename.split('.').pop() ?? 'file'}`;
    exportsBox.append(link);
  }
}

async function runAudit(): Promise<void> {
  runButton.disabled = true;
  statusLine.textContent = 'Checking this page (read-only)…';
  summary.replaceChildren();
  exportsBox.replaceChildren();
  try {
    const tabId = await activeTabId();
    if (tabId === null) {
      statusLine.textContent = 'No active tab was found.';
      return;
    }
    const response: unknown = await chrome.runtime.sendMessage({ type: RUN_AUDIT_MESSAGE, tabId });
    if (!isAuditResponse(response)) {
      statusLine.textContent = 'The audit service did not respond.';
      return;
    }
    renderOutcome(response);
  } catch (error) {
    statusLine.textContent = sanitizeErrorMessage(error);
  } finally {
    runButton.disabled = false;
  }
}

function renderOutcome(response: AuditResponse): void {
  if (!response.ok) {
    statusLine.textContent = response.error;
    return;
  }
  statusLine.textContent = 'Audit complete.';
  renderReport(response.report, response.localBusinessApplicable);
}

runButton.addEventListener('click', () => {
  void runAudit();
});
