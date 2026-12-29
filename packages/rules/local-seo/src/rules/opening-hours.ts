import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { LocalSeoPage } from '../types.js';
import { getLocalSeoData } from '../input.js';
import { selectPrimaryPages, groupPagesForConsistency } from '../pages.js';
import { extractLocalBusinessNodes, nodeHasOpeningHours } from '../structured-data.js';
import { describeOpeningHours, normalizeOpeningHours } from '../hours.js';
import { referenceEvidence, textEvidence } from '../evidence.js';

const MANUAL_NOTE = 'Manual fix only: this auditor never modifies the website.';

/** Rule 11: opening hours must be declared in structured data or on the page. */
export const missingOpeningHoursRule: AuditRule = {
  id: 'local-seo.missing-opening-hours',
  title: 'Missing opening hours',
  description: 'Businesses with a physical location should publish opening hours.',
  category: 'local-seo',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'business-info', 'hours'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    let pages = selectPrimaryPages(data.pages);
    if (data.pages.length > 1) {
      const anyHours = data.pages.some((page) => {
        const nodes = page.jsonLd === undefined ? [] : extractLocalBusinessNodes(page.jsonLd ?? []);
        const declared = page.openingHours !== undefined && page.openingHours !== null && page.openingHours.length > 0;
        return declared || nodes.some((node) => nodeHasOpeningHours(node));
      });
      if (anyHours) return [];
      pages = pages.slice(0, 1);
    }
    for (const page of pages) {
      const nodes = page.jsonLd === undefined ? [] : extractLocalBusinessNodes(page.jsonLd ?? []);
      if (nodes.some((node) => nodeHasOpeningHours(node))) {
        continue;
      }
      const declaredHours = page.openingHours;
      const hasDeclaredHours = declaredHours !== undefined && declaredHours !== null && declaredHours.length > 0;
      if (hasDeclaredHours) {
        continue;
      }
      // Neither structured data nor visible hours were collected: missing evidence.
      if (nodes.length === 0 && declaredHours === undefined) {
        continue;
      }
      findings.push({
        title: 'No opening hours found',
        description: data.pages.length > 1
          ? `None of the ${data.pages.length} audited business pages has opening hours.`
          : nodes.length > 0
          ? `The LocalBusiness structured data on ${page.url} declares no opening hours and no visible hours were detected.`
          : `No opening hours were found on ${page.url}.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Opening hours', '(none detected)'),
        ],
        recommendation: `Publish opening hours (visible text and openingHoursSpecification). ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

interface HoursObservation {
  page: LocalSeoPage;
  signature: string;
  readable: string;
}

/** Rule 15: opening hours must be consistent within the same location. */
export const inconsistentOpeningHoursRule: AuditRule = {
  id: 'local-seo.inconsistent-opening-hours',
  title: 'Inconsistent opening hours',
  description: 'Pages of the same location should publish identical opening hours.',
  category: 'local-seo',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'business-info', 'hours', 'multi-page'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];

    for (const group of groupPagesForConsistency(data)) {
      const observations: HoursObservation[] = [];
      for (const page of group) {
        if (page.openingHours === undefined || page.openingHours === null || page.openingHours.length === 0) {
          continue;
        }
        observations.push({
          page,
          signature: normalizeOpeningHours(page.openingHours),
          readable: describeOpeningHours(page.openingHours),
        });
      }
      if (observations.length < 2) {
        continue;
      }
      const counts = new Map<string, { readable: string; count: number }>();
      for (const observation of observations) {
        const entry = counts.get(observation.signature);
        if (entry === undefined) {
          counts.set(observation.signature, { readable: observation.readable, count: 1 });
        } else {
          entry.count += 1;
        }
      }
      if (counts.size < 2) {
        continue;
      }
      const ranked = [...counts.entries()].sort((a, b) => b[1].count - a[1].count);
      const winner = ranked[0];
      if (winner === undefined) {
        continue;
      }
      const runnerUp = ranked[1];
      const tie = runnerUp !== undefined && runnerUp[1].count === winner[1].count;
      for (const observation of observations) {
        if (observation.signature === winner[0]) {
          continue;
        }
        findings.push({
          title: 'Opening hours differ across pages',
          description: `Opening hours on ${observation.page.url} (${observation.readable}) differ from the hours used on other pages (${winner[1].readable}).`,
          confidence: tie ? 'medium' : 'high',
          key: observation.page.url,
          location: observation.page.url,
          evidence: [
            referenceEvidence('Page', observation.page.url),
            textEvidence('Found', observation.readable),
            textEvidence('Expected (other pages)', winner[1].readable),
          ],
          recommendation: `Publish identical opening hours on every page of the same location. ${MANUAL_NOTE}`,
        });
      }
    }

    return findings;
  },
};
