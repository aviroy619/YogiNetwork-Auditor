import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getLocalSeoData } from '../input.js';
import { formatAddressValue, isBlank, normalizeAddress, phoneKey, stripLegalSuffix } from '../normalize.js';
import {
  extractLocalBusinessNodes,
  readAddress,
  readName,
  readTelephones,
} from '../structured-data.js';
import { referenceEvidence, textEvidence } from '../evidence.js';

const MANUAL_NOTE = 'Manual fix only: this auditor never modifies the website.';

/** Rule 10: structured data must agree with the visible business information. */
export const structuredDataMismatchRule: AuditRule = {
  id: 'local-seo.structured-data-mismatch',
  title: 'Structured data differs from visible business information',
  description: 'LocalBusiness structured data should match the business name, phone and address shown on the page.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['local-seo', 'structured-data', 'nap'],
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
      const visibleName = typeof page.businessName === 'string' ? page.businessName : '';
      const visibleAddress = formatAddressValue(page.address);
      const visiblePhones = page.phones ?? [];
      const visiblePhoneKeys = visiblePhones
        .map((phone) => phoneKey(phone))
        .filter((key): key is string => key !== undefined);

      nodes.forEach((node, index) => {
        const nodeName = readName(node);
        if (
          nodeName !== undefined &&
          !isBlank(visibleName) &&
          stripLegalSuffix(nodeName) !== stripLegalSuffix(visibleName)
        ) {
          findings.push({
            title: 'Structured data name differs from the visible business name',
            description: `The LocalBusiness node on ${page.url} says "${nodeName}" while the page shows "${visibleName}".`,
            confidence: 'medium',
            classification: 'heuristic',
            key: `${page.url}#sd-name-${index + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('Structured data name', nodeName),
              textEvidence('Visible business name', visibleName),
            ],
            recommendation: `Align the LocalBusiness name with the name displayed on the page. ${MANUAL_NOTE}`,
          });
        }

        const schemaPhones = readTelephones(node);
        const schemaPhoneKeys = schemaPhones
          .map((phone) => phoneKey(phone))
          .filter((key): key is string => key !== undefined);
        if (
          schemaPhoneKeys.length > 0 &&
          page.phones !== undefined &&
          page.phones !== null &&
          visiblePhoneKeys.length > 0 &&
          !schemaPhoneKeys.some((key) => visiblePhoneKeys.includes(key))
        ) {
          findings.push({
            title: 'Structured data phone differs from the visible phone number',
            description: `The LocalBusiness node on ${page.url} lists ${schemaPhones.join(', ')} while the page shows ${visiblePhones.join(', ')}.`,
            confidence: 'high',
            key: `${page.url}#sd-phone-${index + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              textEvidence('Structured data phone', schemaPhones.join(', ')),
              textEvidence('Visible phone', visiblePhones.join(', ')),
            ],
            recommendation: `Use the same phone number in the LocalBusiness node and on the page. ${MANUAL_NOTE}`,
          });
        }

        const schemaAddress = readAddress(node);
        if (schemaAddress !== undefined && !isBlank(visibleAddress)) {
          const schemaKey = normalizeAddress(schemaAddress);
          const visibleKey = normalizeAddress(visibleAddress);
          // Token comparison ignores ordering and lets structured data omit
          // components (region/country) that the page still shows.
          const visibleTokens = new Set(visibleKey.split(' ').filter(Boolean));
          const matches = schemaKey
            .split(' ')
            .filter(Boolean)
            .every((token) => visibleTokens.has(token));
          if (schemaKey !== '' && visibleKey !== '' && !matches) {
            findings.push({
              title: 'Structured data address differs from the visible address',
              description: `The LocalBusiness address on ${page.url} (${formatAddressValue(schemaAddress)}) does not match the address shown on the page (${visibleAddress}).`,
              severity: 'high',
              confidence: 'high',
              key: `${page.url}#sd-address-${index + 1}`,
              location: page.url,
              evidence: [
                referenceEvidence('Page', page.url),
                textEvidence('Structured data address', formatAddressValue(schemaAddress)),
                textEvidence('Visible address', visibleAddress),
              ],
              recommendation: `Use the same postal address in the LocalBusiness node and on the page. ${MANUAL_NOTE}`,
            });
          }
        }
      });
    }

    return findings;
  },
};
