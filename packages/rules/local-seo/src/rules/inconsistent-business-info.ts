import type { AuditRule, FindingInput, Severity } from '@yoginetwork/contracts';
import type { LocalSeoData, LocalSeoPage } from '../types.js';
import { getLocalSeoData } from '../input.js';
import {
  formatAddressValue,
  normalizeAddress,
  phoneKey,
  stripLegalSuffix,
} from '../normalize.js';
import { findInconsistencies } from '../pages.js';
import { referenceEvidence, textEvidence } from '../evidence.js';

const MANUAL_NOTE = 'Manual fix only: this auditor never modifies the website.';

function buildFindings(
  ruleTitle: string,
  fieldLabel: string,
  severity: Severity,
  read: (page: LocalSeoPage) => string | null | undefined,
  normalize: (raw: string) => string,
  contextData: LocalSeoData,
): FindingInput[] {
  const result = findInconsistencies(contextData, read, normalize);
  if (result === undefined) {
    return [];
  }
  return result.mismatches.map((mismatch) => ({
    title: `${ruleTitle} differs across pages`,
    description: `The ${fieldLabel} on ${mismatch.page.url} ("${mismatch.raw}") differs from "${mismatch.expected}" used elsewhere on this location.`,
    severity,
    confidence: result.confidence,
    key: mismatch.page.url,
    location: mismatch.page.url,
    evidence: [
      referenceEvidence('Page', mismatch.page.url),
      textEvidence('Found', mismatch.raw),
      textEvidence('Expected (other pages)', mismatch.expected),
    ],
    recommendation: `Use one consistent ${fieldLabel} on every page of the same location. ${MANUAL_NOTE}`,
  }));
}

function readPhoneList(page: LocalSeoPage): string | null | undefined {
  const phones = page.phones;
  if (phones === undefined) {
    return undefined;
  }
  if (phones === null) {
    return null;
  }
  return phones.join(', ');
}

function normalizePhoneList(raw: string): string {
  const keys = raw
    .split(',')
    .map((entry) => phoneKey(entry))
    .filter((key): key is string => key !== undefined);
  return [...new Set(keys)].sort()
    .join('|');
}

export const inconsistentBusinessNameRule: AuditRule = {
  id: 'local-seo.inconsistent-business-name',
  title: 'Inconsistent business name',
  description: 'The business name should be identical on every page that belongs to the same location.',
  category: 'local-seo',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'business-info', 'nap', 'multi-page'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    return buildFindings(
      'Business name',
      'business name',
      'medium',
      (page) => page.businessName,
      (raw) => stripLegalSuffix(raw),
      data,
    );
  },
};

export const inconsistentBusinessPhoneRule: AuditRule = {
  id: 'local-seo.inconsistent-business-phone',
  title: 'Inconsistent phone number',
  description: 'Phone numbers should be identical on every page that belongs to the same location.',
  category: 'local-seo',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'business-info', 'nap', 'multi-page'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    return buildFindings(
      'Phone number',
      'phone number',
      'medium',
      readPhoneList,
      normalizePhoneList,
      data,
    );
  },
};

export const inconsistentBusinessAddressRule: AuditRule = {
  id: 'local-seo.inconsistent-business-address',
  title: 'Inconsistent business address',
  description: 'The business address should be identical on every page that belongs to the same location.',
  category: 'local-seo',
  defaultSeverity: 'high',
  tags: ['local-seo', 'business-info', 'nap', 'multi-page'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    return buildFindings(
      'Business address',
      'business address',
      'high',
      (page) => formatAddressValue(page.address),
      (raw) => normalizeAddress(raw),
      data,
    );
  },
};
