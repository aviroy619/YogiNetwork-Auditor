import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getLocalSeoData } from '../input.js';
import { isTelLink, parseTelHref } from '../links.js';
import { normalizePhone, normalizeWhitespace } from '../normalize.js';
import { attributeEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 13: every tel: link must contain a usable phone number. */
export const invalidClickToCallRule: AuditRule = {
  id: 'local-seo.invalid-click-to-call',
  title: 'Invalid click-to-call link',
  description: 'tel: links must contain a valid phone number, otherwise mobile visitors cannot start a call.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'conversion', 'phone'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];

    for (const page of data.pages) {
      if (page.links === undefined || page.links === null) {
        continue;
      }
      page.links.forEach((link, index) => {
        if (!isTelLink(link.href)) {
          return;
        }
        const payload = parseTelHref(link.href);
        if (normalizePhone(payload) !== undefined) {
          return;
        }
        const reason = normalizeWhitespace(payload) === ''
          ? 'The tel: link has no number.'
          : `"${normalizeWhitespace(payload)}" is not a valid phone number (7-15 digits expected).`;
        findings.push({
          title: 'Invalid click-to-call link',
          description: `A tel: link on ${page.url} cannot start a call: ${reason}`,
          key: `${page.url}#tel-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('href', link.href),
            textEvidence('Parsed number', normalizeWhitespace(payload) === '' ? '(empty)' : payload),
            textEvidence('Problem', reason),
          ],
          recommendation: 'Use a complete international phone number in the tel: href, e.g. tel:+15550100. Manual fix only: this auditor never modifies the website.',
        });
      });
    }

    return findings;
  },
};
