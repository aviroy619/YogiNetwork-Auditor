import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getSchemaData } from '../input.js';
import {
  asArray,
  isArticleLike,
  isBlank,
  isProduct,
  normalizeText,
  numberOf,
  readProperty,
  resolveEntity,
  scalarString,
} from '../entities.js';
import { pageEntities } from '../validation.js';
import { MANUAL_NOTE, referenceEvidence, textEvidence } from '../evidence.js';

function differs(entityValue: string | undefined, visibleValue: string | null | undefined): boolean {
  if (entityValue === undefined || isBlank(visibleValue ?? null)) {
    return false;
  }
  return normalizeText(entityValue) !== normalizeText(visibleValue ?? '');
}

/**
 * Rule 20: Product/Article structured data must match the visible page content.
 * Organization/LocalBusiness NAP consistency is owned by the Local SEO package,
 * so it is deliberately excluded here to avoid duplicate findings.
 */
export const structuredDataConsistencyRule: AuditRule = {
  id: 'schema.inconsistent-with-visible-content',
  title: 'Structured data inconsistent with visible content',
  description: 'Product and Article markup must match what visitors see on the page.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'consistency'],
  evaluate(context) {
    const data = getSchemaData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.visible === undefined || page.visible === null) {
        continue;
      }
      const visible = page.visible;
      const entities = pageEntities(page);
      entities.forEach((entity, index) => {
        if (entity.nested === true) {
          return;
        }
        if (isProduct(entity)) {
          const name = scalarString(readProperty(entity, 'name'));
          if (differs(name, visible.name)) {
            findings.push({
              title: 'Product name differs from the visible name',
              description: `The Product markup on ${page.url} says "${name}" while the page shows "${visible.name}".`,
              key: `${page.url}#visible-name-${entity.blockIndex ?? 0}-${index}`,
              location: page.url,
              evidence: [
                referenceEvidence('Page', page.url),
                textEvidence('Structured data', name ?? '(none)'),
                textEvidence('Visible content', visible.name ?? '(none)'),
              ],
              recommendation: `Align the Product name with the visible product title. ${MANUAL_NOTE}`,
            });
          }
          const offers = asArray(readProperty(entity, 'offers'));
          const offer = offers.length > 0 ? resolveEntity(offers[0], entities) : undefined;
          if (offer !== undefined) {
            const price = numberOf(readProperty(offer, 'price'));
            const visiblePrice = numberOf(visible.price);
            if (price !== undefined && visiblePrice !== undefined && Math.abs(price - visiblePrice) > 0.005) {
              findings.push({
                title: 'Product price differs from the visible price',
                description: `The Offer on ${page.url} declares ${price} while the page shows ${visiblePrice}.`,
                severity: 'high',
                key: `${page.url}#visible-price-${entity.blockIndex ?? 0}-${index}`,
                location: page.url,
                evidence: [
                  referenceEvidence('Page', page.url),
                  textEvidence('Structured data price', String(price)),
                  textEvidence('Visible price', String(visiblePrice)),
                ],
                recommendation: `Show the same price in the markup and on the page. ${MANUAL_NOTE}`,
              });
            }
            const currency = scalarString(readProperty(offer, 'priceCurrency'));
            if (currency !== undefined && !isBlank(visible.currency ?? null)
              && currency.toLowerCase() !== (visible.currency ?? '').trim().toLowerCase()) {
              findings.push({
                title: 'Product currency differs from the visible currency',
                description: `The Offer on ${page.url} declares ${currency} while the page shows ${visible.currency}.`,
                key: `${page.url}#visible-currency-${entity.blockIndex ?? 0}-${index}`,
                location: page.url,
                evidence: [
                  referenceEvidence('Page', page.url),
                  textEvidence('Structured data currency', currency),
                  textEvidence('Visible currency', visible.currency ?? '(none)'),
                ],
                recommendation: `Use the same currency in markup and visible pricing. ${MANUAL_NOTE}`,
              });
            }
          }
          return;
        }
        if (isArticleLike(entity)) {
          const headline = scalarString(readProperty(entity, 'headline'));
          if (differs(headline, visible.headline)) {
            findings.push({
              title: 'Article headline differs from the visible headline',
              description: `The Article markup on ${page.url} says "${headline}" while the page shows "${visible.headline}".`,
              key: `${page.url}#visible-headline-${entity.blockIndex ?? 0}-${index}`,
              location: page.url,
              evidence: [
                referenceEvidence('Page', page.url),
                textEvidence('Structured data', headline ?? '(none)'),
                textEvidence('Visible content', visible.headline ?? '(none)'),
              ],
              recommendation: `Align the Article headline with the visible heading. ${MANUAL_NOTE}`,
            });
          }
        }
      });
    }
    return findings;
  },
};
