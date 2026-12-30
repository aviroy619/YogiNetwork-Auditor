import { buildIssues, countLevels, LEVEL_LABEL, pathOf, plural, type Issue } from './issues.js';
import { CATEGORIES, type SavedAudit } from './types.js';

const MAX_ITEMS = 8;

function areaLabel(issue: Issue): string {
  return CATEGORIES.find((category) => category.id === issue.category)?.label ?? issue.category;
}

function dateText(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char);
}

/** Distinct things an issue affects, ready to list. */
export function affected(issue: Issue): string[] {
  return [...new Set(issue.items.map((item) => {
    const page = item.page === null ? '' : pathOf(item.page);
    if (item.label === null) return page || 'Whole site';
    return page === '' ? item.label : `${item.label} on ${page}`;
  }))];
}

function consistencyRows(audit: SavedAudit): [string, string][] {
  if (audit.consistency === null) return [];
  const row = (label: string, detail: { status: string; pagesCompared: number }): [string, string] => {
    const pages = plural(detail.pagesCompared, 'page');
    if (detail.status === 'consistent') return [label, `The same on ${pages}`];
    if (detail.status === 'inconsistent') return [label, `Different across ${pages}`];
    return [label, `Found on ${pages}, too few to compare`];
  };
  return [row('Name', audit.consistency.name), row('Phone', audit.consistency.phone), row('Address', audit.consistency.address)];
}

export function toHtml(audit: SavedAudit): string {
  const issues = buildIssues(audit);
  const counts = countLevels(issues);
  const reached = audit.pages.filter((page) => page.ok).length;
  const e = escapeHtml;
  const rows = consistencyRows(audit);
  const issueHtml = issues.map((issue) => {
    const items = affected(issue);
    const extra = Math.max(0, items.length - MAX_ITEMS) + issue.unlisted;
    const more = extra > 0 ? `<li>${extra} more</li>` : '';
    return `<section class="issue ${issue.level}">
<h3>${e(issue.title)}</h3>
<p class="meta">${LEVEL_LABEL[issue.level]} priority, ${e(areaLabel(issue))}, found ${plural(issue.items.length + issue.unlisted, 'time')}${issue.needsReview ? ', check by hand' : ''}</p>
${issue.fix === '' ? '' : `<p>${e(issue.fix)}</p>`}
<ul>${items.slice(0, MAX_ITEMS).map((item) => `<li>${e(item)}</li>`).join('')}${more}</ul>
</section>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Website audit: ${e(new URL(audit.settings.url).hostname)}</title>
<style>
body{font:10.5pt/1.5 "Segoe UI",system-ui,sans-serif;color:#14233b;margin:0}
h1{font-size:22pt;line-height:1.2;margin:0 0 4pt;overflow-wrap:anywhere}
h2{font-size:14pt;margin:22pt 0 6pt}
h3{font-size:11.5pt;margin:0}
p{margin:4pt 0}
.sub{color:#4a5b72}
table{border-collapse:collapse;margin-top:6pt}
td,th{text-align:left;padding:4pt 18pt 4pt 0;border-bottom:1px solid #d5dde6}
.issue{break-inside:avoid;padding:9pt 0 9pt 12pt;border-left:4px solid #8493a6;margin:0 0 10pt}
.issue.high{border-color:#c2410c}.issue.medium{border-color:#c98a12}
.meta{color:#4a5b72;font-size:9.5pt}
ul{margin:4pt 0 0;padding-left:16pt;font-size:9.5pt;overflow-wrap:anywhere}
footer{margin-top:24pt;padding-top:8pt;border-top:1px solid #d5dde6;color:#4a5b72;font-size:9pt}
a{color:#1f5fbf}
</style></head><body>
<h1>Website audit for ${e(new URL(audit.settings.url).hostname)}</h1>
<p class="sub">${e(dateText(audit.finishedAt))}, ${plural(reached, 'page')} checked</p>
<h2>Summary</h2>
<table><tr><th>High priority</th><th>Medium priority</th><th>Low priority</th><th>Checks passed</th></tr>
<tr><td>${counts.high}</td><td>${counts.medium}</td><td>${counts.low}</td><td>${audit.passed.length}</td></tr></table>
${rows.length === 0 ? '' : `<h2>Business details across the site</h2><table>${rows.map(([label, text]) => `<tr><th>${label}</th><td>${e(text)}</td></tr>`).join('')}</table>`}
<h2>What to fix</h2>
${issueHtml || '<p>No issues were found in the areas checked.</p>'}
${audit.limitations.length === 0 ? '' : `<h2>What was not checked</h2><ul>${audit.limitations.map((item) => `<li>${e(item)}</li>`).join('')}</ul>`}
<footer>Made with Yogi Network Auditor. <a href="https://yoginetwork.in">yoginetwork.in</a></footer>
</body></html>`;
}

export function toMarkdown(audit: SavedAudit): string {
  const issues = buildIssues(audit);
  const counts = countLevels(issues);
  const text = (value: string): string => value.replace(/([\\`*_[\]<>|])/g, '\\$1').replace(/\s+/g, ' ');
  const lines = [
    `# Website audit for ${new URL(audit.settings.url).hostname}`,
    '',
    `${dateText(audit.finishedAt)}, ${plural(audit.pages.filter((page) => page.ok).length, 'page')} checked`,
    '',
    '| High | Medium | Low | Checks passed |',
    '| ---: | ---: | ---: | ---: |',
    `| ${counts.high} | ${counts.medium} | ${counts.low} | ${audit.passed.length} |`,
  ];
  const rows = consistencyRows(audit);
  if (rows.length > 0) lines.push('', '## Business details across the site', '', ...rows.map(([label, value]) => `- **${label}:** ${text(value)}`));
  lines.push('', '## What to fix');
  if (issues.length === 0) lines.push('', 'No issues were found in the areas checked.');
  for (const issue of issues) {
    const items = affected(issue);
    lines.push('', `### ${text(issue.title)}`, '', `${LEVEL_LABEL[issue.level]} priority, ${areaLabel(issue)}, found ${plural(issue.items.length + issue.unlisted, 'time')}${issue.needsReview ? ', check by hand' : ''}`);
    if (issue.fix !== '') lines.push('', text(issue.fix));
    lines.push('', ...items.slice(0, MAX_ITEMS).map((item) => `- ${text(item)}`));
    const extra = Math.max(0, items.length - MAX_ITEMS) + issue.unlisted;
    if (extra > 0) lines.push(`- ${extra} more`);
  }
  if (audit.limitations.length > 0) lines.push('', '## What was not checked', '', ...audit.limitations.map((item) => `- ${text(item)}`));
  lines.push('', '---', '', 'Made with Yogi Network Auditor. https://yoginetwork.in', '');
  return lines.join('\n');
}

/** Quotes a cell, and stops spreadsheets from running website text as a formula. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function toCsv(audit: SavedAudit): string {
  const rows = [['Priority', 'Area', 'Issue', 'Page', 'Affected item', 'How to fix', 'Check by hand', 'Rule']];
  for (const issue of buildIssues(audit)) {
    for (const item of issue.items) {
      rows.push([
        LEVEL_LABEL[issue.level],
        areaLabel(issue),
        issue.title,
        item.page ?? '',
        item.label ?? '',
        issue.fix,
        item.finding.classification === 'confirmed' ? 'No' : 'Yes',
        issue.ruleId,
      ]);
    }
  }
  // The byte order mark makes Excel read the file as UTF-8.
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
