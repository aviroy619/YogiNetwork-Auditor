export type AuditCategory = 'local-seo' | 'technical-seo' | 'structured-data' | 'performance' | 'accessibility' | 'analytics' | 'conversion';
export interface AuditFinding { id: string; ruleId: string; title: string; description: string; severity: 'critical' | 'high' | 'medium' | 'low' | string; [key: string]: unknown; }
export interface AuditReport { target: { url: string; [key: string]: unknown }; findings: AuditFinding[]; summary: { severityCounts?: Record<string, number>; [key: string]: unknown }; [key: string]: unknown; }
export interface AuditOptions { site?: boolean; maxPages?: number; browser?: boolean; categories?: readonly AuditCategory[]; signal?: AbortSignal; transport?: unknown; dnsLookup?: unknown; onProgress?: (event: unknown) => void; }
export interface AuditResult { report: AuditReport; limitations: string[]; }
export function auditSite(url: string, options?: AuditOptions): Promise<AuditResult>;
