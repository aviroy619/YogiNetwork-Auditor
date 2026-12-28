import type { AuditReport } from '@yoginetwork/contracts';

/** Message type sent from the popup to the service worker. */
export const RUN_AUDIT_MESSAGE = 'run-audit';

export interface RunAuditRequest {
  type: typeof RUN_AUDIT_MESSAGE;
  tabId: number;
}

export type AuditResponse =
  | { ok: true; report: AuditReport; localBusinessApplicable: boolean }
  | { ok: false; error: string };

export function isRunAuditRequest(value: unknown): value is RunAuditRequest {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as { type?: unknown; tabId?: unknown };
  return (
    candidate.type === RUN_AUDIT_MESSAGE &&
    typeof candidate.tabId === 'number' &&
    Number.isInteger(candidate.tabId) &&
    candidate.tabId >= 0
  );
}

export function isAuditResponse(value: unknown): value is AuditResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as { ok?: unknown; error?: unknown };
  return candidate.ok === true || (candidate.ok === false && typeof candidate.error === 'string');
}

const AUDITABLE_PROTOCOLS = new Set(['http:', 'https:']);

/** Only web pages are audited. Browser-internal pages and file URLs are refused. */
export function isAuditableUrl(value: string): boolean {
  try {
    return AUDITABLE_PROTOCOLS.has(new URL(value).protocol);
  } catch {
    return false;
  }
}

const URL_PATTERN = /https?:\/\/[^\s'"<>)]+/g;
const MAX_ERROR_LENGTH = 300;

/**
 * Makes an error safe to show or log: URLs lose their query strings and fragments,
 * which can carry session tokens, and the text is length-limited.
 */
export function sanitizeErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(URL_PATTERN, (url) => url.split(/[?#]/)[0] ?? '').slice(0, MAX_ERROR_LENGTH);
}
