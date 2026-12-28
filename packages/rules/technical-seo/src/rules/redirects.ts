import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { TechnicalSeoConfig } from '../config.js';
import { getTechnicalSeoData } from '../input.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 29: redirect chains longer than the configured maximum. */
export function createRedirectChainRule(config: TechnicalSeoConfig): AuditRule {
  return {
    id: 'technical-seo.redirect-chain',
    title: 'Redirect chain',
    description: 'Each URL should redirect at most once (one hop) before the final destination.',
    category: 'technical-seo',
    defaultSeverity: 'medium',
    tags: ['technical-seo', 'redirects'],
    evaluate(context) {
      const data = getTechnicalSeoData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      for (const page of data.pages) {
        const redirect = page.redirect;
        if (redirect === undefined || redirect === null) {
          continue;
        }
        const hops = redirect.hops
          ?? (redirect.chain !== undefined && redirect.chain !== null && redirect.chain.length > 1
            ? redirect.chain.length - 1
            : undefined);
        if (hops === undefined || hops === null || hops <= config.maxRedirectHops) {
          continue;
        }
        findings.push({
          title: 'URL redirects through a chain',
          description: `${page.url} takes ${hops} redirect hops before the final URL, above the configured maximum of ${config.maxRedirectHops}.`,
          key: page.url,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            metricEvidence('Redirect hops', String(hops)),
            metricEvidence('Configured maximum', String(config.maxRedirectHops)),
            ...(redirect.chain !== undefined && redirect.chain !== null
              ? [textEvidence('Chain', redirect.chain.join(' → '))]
              : []),
          ],
          recommendation: `Point the URL directly at the final destination and remove intermediate redirects. ${MANUAL_NOTE}`,
        });
      }
      return findings;
    },
  };
}

/** Rule 30: redirect loops. */
export const redirectLoopRule: AuditRule = {
  id: 'technical-seo.redirect-loop',
  title: 'Redirect loop',
  description: 'A redirect loop prevents the page from loading.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'redirects'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.redirect?.loop !== true) {
        continue;
      }
      findings.push({
        title: 'Redirect loop detected',
        description: `${page.url} is part of a redirect loop and never reaches a final page.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          ...(page.redirect.chain !== undefined && page.redirect.chain !== null
            ? [textEvidence('Chain', page.redirect.chain.join(' → '))]
            : []),
        ],
        recommendation: `Break the loop by pointing one of the URLs at a real page. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

/** Rule 38: HTTPS URLs redirecting to insecure HTTP. */
export const httpsToHttpRedirectRule: AuditRule = {
  id: 'technical-seo.https-to-http-redirect',
  title: 'HTTPS to HTTP redirect',
  description: 'Secure URLs must not redirect to insecure HTTP.',
  category: 'technical-seo',
  defaultSeverity: 'high',
  tags: ['technical-seo', 'redirects', 'security'],
  evaluate(context) {
    const data = getTechnicalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.redirect?.httpsToHttp !== true) {
        continue;
      }
      findings.push({
        title: 'HTTPS URL redirects to HTTP',
        description: `${page.url} downgrades the connection from HTTPS to HTTP, so the page loads insecurely.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          textEvidence('Redirect direction', 'https → http'),
          ...(page.redirect.chain !== undefined && page.redirect.chain !== null
            ? [textEvidence('Chain', page.redirect.chain.join(' → '))]
            : []),
        ],
        recommendation: `Redirect HTTP to HTTPS only and serve the final page over TLS. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};
