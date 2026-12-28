import type { AuditRule } from '@yoginetwork/contracts';
import { getLocalSeoData } from '@yoginetwork/rules-local-seo';

/** Page-specific malformed mailto links are actionable even when no business profile is expected. */
export const invalidEmailLinkRule: AuditRule = {
  id: 'local-seo.invalid-email-link',
  title: 'Invalid email link',
  description: 'A mailto link must contain a usable email address.',
  category: 'local-seo',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'contact'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) return [];
    return data.pages.flatMap((page) => (page.links ?? []).filter((link) => /^mailto:/i.test(link.href)).flatMap((link, index) => {
      const address = link.href.slice(7).split('?')[0]?.trim() ?? '';
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return [];
      return [{ title: 'Email link has no valid address', description: `A mailto link on ${page.url} cannot open a valid email recipient.`, key: `${page.url}#mailto-${index}`, location: page.url, evidence: [{ type: 'attribute' as const, label: 'href', value: link.href.slice(0, 200) }], recommendation: 'Correct the mailto: address in the link.' }];
    }));
  },
};
