import { randomUUID } from 'node:crypto';
import type { AuditResult } from '@yoginetwork/auditor';

export interface StoredAudit { id: string; url: string; result: AuditResult; }
const audits: StoredAudit[] = [];

export function saveAudit(url: string, result: AuditResult): StoredAudit {
  const audit = { id: randomUUID(), url, result };
  audits.push(audit);
  if (audits.length > 10) audits.shift();
  return audit;
}

export function findAudit(id: string): StoredAudit | undefined { return audits.find((audit) => audit.id === id); }
export function auditCount(): number { return audits.length; }
