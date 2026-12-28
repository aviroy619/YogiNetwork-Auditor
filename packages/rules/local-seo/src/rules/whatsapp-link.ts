import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getLocalSeoData } from '../input.js';
import { parseWhatsappLink } from '../links.js';
import { attributeEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 14: WhatsApp links must carry a valid international number. */
export const invalidWhatsappLinkRule: AuditRule = {
  id: 'local-seo.invalid-whatsapp-link',
  title: 'Invalid WhatsApp link',
  description: 'WhatsApp links must contain a valid international phone number to open a chat.',
  category: 'conversion',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'conversion', 'whatsapp'],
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
        const check = parseWhatsappLink(link.href);
        if (check.kind !== 'invalid') {
          return;
        }
        findings.push({
          title: 'Invalid WhatsApp link',
          description: `A WhatsApp link on ${page.url} will not open a chat: ${check.reason}`,
          key: `${page.url}#whatsapp-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('href', link.href),
            textEvidence('Problem', check.reason),
          ],
          recommendation: 'Use https://wa.me/<number> with a 7-15 digit international number, or api.whatsapp.com/send?phone=<number>. Manual fix only: this auditor never modifies the website.',
        });
      });
    }

    return findings;
  },
};
