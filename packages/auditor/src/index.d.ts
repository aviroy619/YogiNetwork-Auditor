import type { AuditReport } from '@yoginetwork/contracts';
import type { DnsLookup, HttpTransport } from '@yoginetwork/crawler';
export type AuditCategory = 'local-seo' | 'technical-seo' | 'structured-data' | 'performance' | 'accessibility' | 'analytics' | 'conversion';
export interface AuditOptions { site?: boolean; maxPages?: number; browser?: boolean; categories?: readonly AuditCategory[]; signal?: AbortSignal; transport?: HttpTransport; dnsLookup?: DnsLookup; onProgress?: (event: unknown) => void; }
export interface AuditResult { report: AuditReport & { summary: { bySeverity: Record<string, number>; totalFindings: number; rulesExecuted: number; rulesSkipped: number } }; limitations: string[]; }
export function auditSite(url: string, options?: AuditOptions): Promise<AuditResult>;
