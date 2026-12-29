export type AuditCategory = 'local-seo' | 'technical-seo' | 'structured-data' | 'performance' | 'accessibility' | 'analytics' | 'conversion';
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type EvidenceType = 'html' | 'attribute' | 'text' | 'header' | 'metric' | 'reference' | 'other';
export interface FindingEvidence { type: EvidenceType; value: unknown; source?: string; [key: string]: unknown; }
export interface AuditFinding { id: string; ruleId: string; title: string; description: string; recommendation?: string; location?: string; severity: Severity | string; [key: string]: unknown; }
export interface AuditSummary { totalFindings: number; bySeverity: Record<string, number>; rulesExecuted: number; rulesSkipped: number; [key: string]: unknown; }
export interface AuditReport { target: { url: string; [key: string]: unknown }; findings: AuditFinding[]; summary: AuditSummary; results?: unknown[]; [key: string]: unknown; }
export interface TransportResponse { url: string; statusCode: number; headers: Readonly<Record<string, string>>; body: Uint8Array; ttfbMs: number | null; truncated?: boolean | null; }
export interface TransportRequest { url: string; method?: string; headers?: Readonly<Record<string, string>>; maxBytes: number; signal?: AbortSignal; }
export type HttpTransport = { request(request: TransportRequest): Promise<TransportResponse> };
export type DnsLookup = (hostname: string) => Promise<readonly string[]>;
export interface AuditOptions { site?: boolean; maxPages?: number; browser?: boolean; categories?: readonly AuditCategory[]; signal?: AbortSignal; transport?: HttpTransport; dnsLookup?: DnsLookup; onProgress?: (event: unknown) => void; }
export interface BusinessConsistencyDetail { status: 'consistent' | 'inconsistent' | 'not enough data'; pagesCompared: number; }
export interface BusinessConsistency { name: BusinessConsistencyDetail; phone: BusinessConsistencyDetail; address: BusinessConsistencyDetail; }
export interface AuditResult { report: AuditReport; limitations: string[]; pagesAudited: number; businessConsistency?: BusinessConsistency; }
export function auditSite(url: string, options?: AuditOptions): Promise<AuditResult>;
