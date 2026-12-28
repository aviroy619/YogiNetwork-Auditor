import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getLocalSeoData } from '../input.js';
import { selectPrimaryPages } from '../pages.js';
import {
  extractLocalBusinessNodes,
  readAddress,
  readName,
  readTelephones,
  type StructuredDataNode,
} from '../structured-data.js';
import { metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

const MANUAL_NOTE = 'Manual fix only: this auditor never modifies the website.';

function nodeTypes(node: StructuredDataNode): string {
  const type = node['@type'];
  if (Array.isArray(type)) {
    return type.map((entry) => String(entry)).join(', ');
  }
  return typeof type === 'string' ? type : 'LocalBusiness';
}

function missingRequiredFields(node: StructuredDataNode): string[] {
  const missing: string[] = [];
  if (readName(node) === undefined) {
    missing.push('name');
  }
  if (readTelephones(node).length === 0) {
    missing.push('telephone');
  }
  const address = readAddress(node);
  if (address === undefined) {
    missing.push('address');
  } else {
    if (address.streetAddress === undefined) missing.push('address.streetAddress');
    if (address.addressLocality === undefined) missing.push('address.addressLocality');
    if (address.postalCode === undefined) missing.push('address.postalCode');
  }
  return missing;
}

export const missingLocalBusinessSchemaRule: AuditRule = {
  id: 'local-seo.missing-localbusiness-schema',
  title: 'Missing LocalBusiness structured data',
  description: 'Primary pages should describe the business with LocalBusiness structured data.',
  category: 'structured-data',
  defaultSeverity: 'high',
  tags: ['local-seo', 'structured-data', 'json-ld'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of selectPrimaryPages(data.pages)) {
      // jsonLd === undefined means structured data was not collected (missing evidence).
      if (page.jsonLd === undefined) {
        continue;
      }
      const blocks = page.jsonLd ?? [];
      if (extractLocalBusinessNodes(blocks).length > 0) {
        continue;
      }
      findings.push({
        title: 'No LocalBusiness structured data found',
        description: `${page.url} carries no LocalBusiness JSON-LD, so search engines cannot reliably associate the page with a physical business.`,
        key: page.url,
        location: page.url,
        evidence: [
          referenceEvidence('Page', page.url),
          metricEvidence('JSON-LD blocks checked', String(blocks.length)),
          textEvidence('LocalBusiness nodes', '0'),
        ],
        recommendation: `Add a LocalBusiness JSON-LD block with name, address, telephone and opening hours. ${MANUAL_NOTE}`,
      });
    }
    return findings;
  },
};

export const incompleteLocalBusinessSchemaRule: AuditRule = {
  id: 'local-seo.incomplete-localbusiness-schema',
  title: 'Incomplete LocalBusiness structured data',
  description: 'LocalBusiness structured data must include name, telephone and a complete postal address.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'structured-data', 'json-ld'],
  evaluate(context) {
    const data = getLocalSeoData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.jsonLd === undefined) {
        continue;
      }
      const nodes = extractLocalBusinessNodes(page.jsonLd ?? []);
      nodes.forEach((node, index) => {
        const missing = missingRequiredFields(node);
        if (missing.length === 0) {
          return;
        }
        findings.push({
          title: 'LocalBusiness structured data is incomplete',
          description: `A ${nodeTypes(node)} node on ${page.url} is missing ${missing.length} required property(ies): ${missing.join(', ')}.`,
          key: `${page.url}#localbusiness-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('@type', nodeTypes(node)),
            textEvidence('Missing properties', missing.join(', ')),
          ],
          recommendation: `Add the missing properties to the LocalBusiness JSON-LD block. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
