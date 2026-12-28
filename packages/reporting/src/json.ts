import type { AuditReport } from '@yoginetwork/contracts';

export const JSON_REPORT_SCHEMA = 'yoginetwork.audit-report';
export const JSON_REPORT_VERSION = 1;

export interface JsonReportEnvelope {
  schema: typeof JSON_REPORT_SCHEMA;
  version: typeof JSON_REPORT_VERSION;
  report: AuditReport;
}

/**
 * Wraps an audit report in a versioned envelope and serialises it. Pure: no I/O.
 * Each finding appears once, in `report.findings`. Rule results keep their status and timing,
 * but their `findings` arrays are empty, so the file does not repeat every finding.
 */
export function renderJsonReport(report: AuditReport, indent = 2): string {
  const compact: AuditReport = {
    ...report,
    results: report.results.map((result) => ({ ...result, findings: [] })),
  };
  const envelope: JsonReportEnvelope = {
    schema: JSON_REPORT_SCHEMA,
    version: JSON_REPORT_VERSION,
    report: compact,
  };
  return JSON.stringify(envelope, null, indent);
}
