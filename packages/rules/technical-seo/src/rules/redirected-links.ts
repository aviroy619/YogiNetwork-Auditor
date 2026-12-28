import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getTechnicalSeoData } from '../input.js';
import { isBlank, isSameUrl } from '../helpers.js';
import { MANUAL_NOTE, attributeEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 28: internal links that point at a redirected URL instead of the final URL. */
export const internalLinkToRedirectRule: AuditRule = {
  id: 'technical-seo.internal-link-to-redirect',
  title: 'Internal link points to a redirected URL',
  description: 'Internal links should target the final URL to avoid unnecessary redirects.',
  category: 'technical-seo',
  defaultSeverity: 'low',
  tags: ['technical-seo', 'links', 'redirects'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.links === undefined || page.links === null) {
        continue;
      }
      page.links.forEach((link, index) => {
        if (link.internal !== true) {
          return;
        }
        const redirectedTo = link.redirectedTo;
        if (typeof redirectedTo !== 'string' || isBlank(redirectedTo)) {
          return;
        }
        if (isSameUrl(link.href, redirectedTo)) {
          return;
        }
        findings.push({
          title: 'Internal link targets a redirect',
          description: `A link on ${page.url} points to ${link.href}, which redirects to ${redirectedTo}. Linking straight to the final URL avoids an extra request.`,
          key: `${page.url}#redirect-link-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('href', link.href),
            textEvidence('Redirects to', redirectedTo),
          ],
          recommendation: `Update the link to the final destination URL. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
