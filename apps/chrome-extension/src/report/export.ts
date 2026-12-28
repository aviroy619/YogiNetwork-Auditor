import type { AuditReport } from '@yoginetwork/contracts';
import { renderJsonReport, renderMarkdownReport } from '@yoginetwork/reporting';

export interface ExportFile {
  filename: string;
  mimeType: string;
  content: string;
}

export interface ExportFiles {
  json: ExportFile;
  markdown: ExportFile;
}

function hostForFilename(url: string): string {
  try {
    return new URL(url).hostname.replace(/[^a-z0-9.-]/gi, '-') || 'page';
  } catch {
    return 'page';
  }
}

/** Builds the two downloadable files for a report. Pure: the popup decides how to save them. */
export function buildExportFiles(report: AuditReport): ExportFiles {
  const stamp = report.startedAt.replace(/[:.]/g, '-');
  const base = `local-business-audit-${hostForFilename(report.target.url)}-${stamp}`;
  return {
    json: { filename: `${base}.json`, mimeType: 'application/json', content: renderJsonReport(report) },
    markdown: { filename: `${base}.md`, mimeType: 'text/markdown', content: renderMarkdownReport(report) },
  };
}
