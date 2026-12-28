import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoPage } from '../types.js';
import { getTechnicalSeoData } from '../input.js';
import { isBlank, isSameUrl, pageUrl, urlKey } from '../helpers.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 25: canonical chains and loops between audited pages. */
export const canonicalChainOrLoopRule: AuditRule = {
  id: 'technical-seo.canonical-chain-or-loop',
  title: 'Canonical chains or loops',
  description: 'Canonical URLs should point directly to the final URL, never in a chain or loop.',
  category: 'technical-seo',
  defaultSeverity: 'medium',
  tags: ['technical-seo', 'canonical'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const byUrl = new Map<string, TechnicalSeoPage>();
    for (const page of data.pages) {
      byUrl.set(urlKey(page.url), page);
      if (page.finalUrl !== undefined && page.finalUrl !== null) {
        byUrl.set(urlKey(page.finalUrl), page);
      }
    }

    const findings: FindingInput[] = [];
    const reportedLoops = new Set<string>();

    for (const page of data.pages) {
      const canonical = page.canonical;
      if (typeof canonical !== 'string' || isBlank(canonical)) {
        continue;
      }
      const firstTarget = page.canonicalTarget?.url ?? canonical;
      // A self-referencing canonical is valid and cannot form a chain or loop.
      if (isSameUrl(firstTarget, pageUrl(page))) {
        continue;
      }
      const seen = new Set<string>([urlKey(pageUrl(page))]);
      let current: string | null = firstTarget;
      let hops = 0;
      let loop = false;

      while (current !== null) {
        const key = urlKey(current);
        if (seen.has(key)) {
          loop = true;
          break;
        }
        seen.add(key);
        hops += 1;
        const next = byUrl.get(key);
        if (next === undefined) {
          break;
        }
        const nextCanonical = next.canonical;
        if (typeof nextCanonical !== 'string' || isBlank(nextCanonical)) {
          break;
        }
        // A self-referencing canonical terminates the chain correctly.
        if (isSameUrl(nextCanonical, pageUrl(next))) {
          break;
        }
        current = nextCanonical;
      }

      if (loop) {
        const loopKey = [...seen].sort().join('|');
        if (reportedLoops.has(loopKey)) {
          continue;
        }
        reportedLoops.add(loopKey);
        findings.push({
          title: 'Canonical loop detected',
          description: `The canonical declarations starting at ${page.url} form a loop, so crawlers cannot determine the canonical URL.`,
          severity: 'high',
          key: `${page.url}#canonical-loop`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Loop members', [...seen].join(' → ')),
          ],
          recommendation: `Break the loop and point every page to one final, self-canonical URL. ${MANUAL_NOTE}`,
        });
        continue;
      }

      if (hops > 1) {
        findings.push({
          title: 'Canonical chain detected',
          description: `${page.url} reaches its canonical destination after ${hops} hops. Point the canonical directly at the final URL.`,
          key: `${page.url}#canonical-chain`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Canonical target', canonical),
            metricEvidence('Hops', String(hops)),
          ],
          recommendation: `Update the canonical to the final destination URL. ${MANUAL_NOTE}`,
        });
      }
    }
    return findings;
  },
};
