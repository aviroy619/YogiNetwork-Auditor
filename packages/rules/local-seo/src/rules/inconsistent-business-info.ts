import type { AuditRule, FindingInput, Severity } from '@yoginetwork/contracts';
import type { LocalSeoData, LocalSeoPage } from '../types.js';
import { getLocalSeoData } from '../input.js';
import {
  formatAddressValue,
  normalizeAddress,
  phoneKey,
  stripLegalSuffix,
} from '../normalize.js';
import { findInconsistencies, groupPagesForConsistency } from '../pages.js';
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

function phoneKeys(page: LocalSeoPage): string[] {
  return [...new Set((page.phones ?? [])
    .map((phone) => phoneKey(phone))
    .filter((key): key is string => key !== undefined))];
}

function phoneFindings(data: LocalSeoData): FindingInput[] {
  const findings: FindingInput[] = [];
  for (const group of groupPagesForConsistency(data)) {
    const pageKeys = group.map((page) => phoneKeys(page));
    const parent = new Map<string, string>();
    const find = (key: string): string => {
      const current = parent.get(key);
      if (current === undefined) {
        parent.set(key, key);
        return key;
      }
      if (current === key) return key;
      const root = find(current);
      parent.set(key, root);
      return root;
    };
    const union = (left: string, right: string): void => {
      const leftRoot = find(left);
      const rightRoot = find(right);
      if (leftRoot !== rightRoot) parent.set(rightRoot, leftRoot);
    };
    for (const keys of pageKeys) {
      keys.forEach((key) => find(key));
      for (let index = 1; index < keys.length; index += 1) union(keys[0] as string, keys[index] as string);
    }
    const componentPages = new Map<string, Set<number>>();
    pageKeys.forEach((keys, pageIndex) => {
      for (const key of keys) {
        const root = find(key);
        const pages = componentPages.get(root) ?? new Set<number>();
        pages.add(pageIndex);
        componentPages.set(root, pages);
      }
    });
    const ranked = [...componentPages.entries()].sort((left, right) => right[1].size - left[1].size);
    const businessRoot = ranked[0]?.[0];
    const tied = ranked.length > 1 && ranked[1]?.[1].size === ranked[0]?.[1].size;
    const businessNumbers = new Set([...parent.keys()].filter((key) => find(key) === businessRoot));
    const expected = [...businessNumbers].join(', ');
    for (let index = 0; index < group.length; index += 1) {
      const page = group[index];
      const keys = pageKeys[index] ?? [];
      if (keys.some((key) => businessNumbers.has(key)) || keys.length === 0 || businessRoot === undefined) continue;
      findings.push({
        title: 'Phone number differs across pages',
        description: `The phone number on ${page.url} does not share a number with the numbers used elsewhere on this location.`,
        severity: 'medium',
        confidence: tied ? 'medium' : 'high',
        key: page.url,
        location: page.url,
        evidence: [referenceEvidence('Page', page.url), textEvidence('Found', page.phones?.join(', ') ?? ''), textEvidence('Expected (other pages)', expected)],
        recommendation: `Use one consistent phone number on every page of the same location. ${MANUAL_NOTE}`,
      });
    }
  }
  return findings;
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
    return phoneFindings(data);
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
