import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTechnicalSeoData } from '../input.js';
import { isHttpUrl, isHttpsUrl, pageUrl } from '../helpers.js';
import { MANUAL_NOTE, attributeEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 37: HTTP resources loaded by HTTPS pages (mixed content). */
export const mixedContentRule: AuditRule = {
  id: 'technical-seo.mixed-content',
  title: 'Mixed-content resources',
  description: 'HTTPS pages must not load active content over HTTP.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'security'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (!isHttpsUrl(pageUrl(page))) {
        continue;
      }
      if (page.resources === undefined || page.resources === null) {
        continue;
      }
      page.resources.forEach((resource, index) => {
        if (!isHttpUrl(resource.url)) {
          return;
        }
        findings.push({
          title: 'Insecure resource on an HTTPS page',
          description: `${page.url} loads ${resource.type ?? 'a resource'} over HTTP (${resource.url}), which browsers may block as mixed content.`,
          key: `${page.url}#mixed-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('Resource URL', resource.url),
            textEvidence('Resource type', resource.type ?? 'unknown'),
          ],
          recommendation: `Load the resource over HTTPS or self-host it. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
