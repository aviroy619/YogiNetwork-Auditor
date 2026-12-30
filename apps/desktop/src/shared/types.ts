import type { AuditCategory, Finding, Severity } from '@yoginetwork/contracts';

export type { AuditCategory, Finding, Severity };

export const CATEGORIES: readonly { id: AuditCategory; label: string }[] = [
  { id: 'local-seo', label: 'Local SEO' },
  { id: 'technical-seo', label: 'Technical SEO' },
  { id: 'structured-data', label: 'Schema' },
  { id: 'performance', label: 'Performance' },
  { id: 'accessibility', label: 'Accessibility' },
  { id: 'analytics', label: 'Tracking' },
  { id: 'conversion', label: 'Conversion' },
];

export interface AuditSettings {
  url: string;
  scope: 'site' | 'page';
  maxPages: number;
  categories: AuditCategory[];
  browser: boolean;
}

export interface AuditedPage {
  url: string;
  ok: boolean;
  statusCode: number | null;
  ttfbMs: number | null;
  error: string | null;
}

export interface PassedCheck {
  ruleId: string;
  title: string;
  category: AuditCategory;
}

export interface ConsistencyDetail {
  status: 'consistent' | 'inconsistent' | 'not enough data';
  pagesCompared: number;
}

export interface Consistency {
  name: ConsistencyDetail;
  phone: ConsistencyDetail;
  address: ConsistencyDetail;
}

/** What the worker sends back when an audit finishes. */
export interface AuditOutcome {
  findings: Finding[];
  passed: PassedCheck[];
  pages: AuditedPage[];
  limitations: string[];
  consistency: Consistency | null;
}

export interface SavedAudit extends AuditOutcome {
  id: string;
  version: 1;
  startedAt: string;
  finishedAt: string;
  settings: AuditSettings;
}

export interface AuditListItem {
  id: string;
  url: string;
  host: string;
  finishedAt: string;
  pages: number;
  high: number;
  medium: number;
  low: number;
}

export interface Comparison {
  previousId: string;
  previousDate: string;
  fixed: number;
  added: number;
}

export interface AuditView {
  audit: SavedAudit;
  comparison: Comparison | null;
}

export interface Progress {
  phase: 'reading' | 'browser' | 'checking';
  done: number;
  total: number;
  url: string;
}

export type WorkerMessage =
  | { type: 'progress'; progress: Progress }
  | { type: 'done'; outcome: AuditOutcome }
  | { type: 'error'; message: string };

export type ExportFormat = 'pdf' | 'csv' | 'markdown' | 'json';

export type StartResult =
  | { status: 'done'; id: string }
  | { status: 'cancelled' }
  | { status: 'error'; message: string };

export interface AuditorApi {
  start(settings: AuditSettings): Promise<StartResult>;
  cancel(): Promise<void>;
  onProgress(listener: (progress: Progress) => void): () => void;
  list(): Promise<AuditListItem[]>;
  open(id: string): Promise<AuditView | null>;
  remove(id: string): Promise<void>;
  exportAudit(id: string, format: ExportFormat): Promise<string | null>;
  openLink(url: string): Promise<void>;
  version(): Promise<string>;
}
