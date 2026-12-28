import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import { getSchemaData } from '../input.js';
import {
  asArray,
  isBlankValue,
  isOfferEntity,
  isProduct,
  numberOf,
  readProperty,
  resolveEntity,
} from '../entities.js';
import { pageEntities } from '../validation.js';
import { MANUAL_NOTE, metricEvidence, referenceEvidence, textEvidence } from '../evidence.js';

/** Rule 15: Product rich results need a complete Offer. */
export const incompleteProductRule: AuditRule = {
  id: 'schema.incomplete-product',
  title: 'Incomplete Product structured data',
  description: 'Product rich results require an Offer with price and priceCurrency.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'product', 'rich-results'],
  evaluate(context) {
    const data = getSchemaData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.entities === undefined || page.entities === null) {
        continue;
      }
      const entities = pageEntities(page);
      entities.forEach((entity, index) => {
        if (!isProduct(entity) || entity.nested === true) {
          return;
        }
        const offers = asArray(readProperty(entity, 'offers'));
        const problems: string[] = [];
        if (offers.length === 0) {
          problems.push('offers is missing');
        }
        for (const raw of offers) {
          const offer = resolveEntity(raw, entities);
          if (offer === undefined) {
            problems.push('offers item could not be resolved');
            continue;
          }
          if (isBlankValue(readProperty(offer, 'price'))) {
            problems.push('offer.price is missing');
          }
          if (isBlankValue(readProperty(offer, 'priceCurrency'))) {
            problems.push('offer.priceCurrency is missing');
          }
        }
        if (problems.length === 0) {
          return;
        }
        findings.push({
          title: 'Product structured data is incomplete',
          description: `The Product entity on ${page.url} cannot produce a complete offer: ${problems.join('; ')}.`,
          key: `${page.url}#product-${entity.blockIndex ?? 0}-${index}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('@type', 'Product'),
            textEvidence('Problems', problems.join('; ')),
            metricEvidence('Offers', String(offers.length)),
          ],
          recommendation: `Provide an Offer with price and priceCurrency (and availability where known). ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};

/** Rule 16: Offer price and currency values must be valid. */
export const invalidPriceRule: AuditRule = {
  id: 'schema.invalid-price',
  title: 'Invalid price or currency',
  description: 'Offer prices must be non-negative numbers and currencies ISO 4217 codes.',
  category: 'structured-data',
  defaultSeverity: 'medium',
  tags: ['schema', 'product', 'offers'],
  evaluate(context) {
    const data = getSchemaData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.entities === undefined || page.entities === null) {
        continue;
      }
      pageEntities(page).forEach((entity, index) => {
        if (!isOfferEntity(entity)) {
          return;
        }
        const problems: string[] = [];
        const priceRaw = readProperty(entity, 'price');
        if (priceRaw !== undefined && priceRaw !== null) {
          const price = numberOf(priceRaw);
          if (price === undefined) {
            problems.push(`price "${String(priceRaw)}" is not numeric`);
          } else if (price < 0) {
            problems.push(`price ${price} is negative`);
          }
        }
        const currencyRaw = readProperty(entity, 'priceCurrency');
        if (currencyRaw !== undefined && currencyRaw !== null) {
          const currency = typeof currencyRaw === 'string' ? currencyRaw.trim() : '';
          if (!/^[A-Za-z]{3}$/.test(currency)) {
            problems.push(`priceCurrency "${String(currencyRaw)}" is not a 3-letter ISO 4217 code`);
          }
        }
        if (problems.length === 0) {
          return;
        }
        findings.push({
          title: 'Offer has an invalid price or currency',
          description: `An Offer on ${page.url} has invalid pricing data: ${problems.join('; ')}.`,
          key: `${page.url}#price-${entity.blockIndex ?? 0}-${index}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            textEvidence('Problems', problems.join('; ')),
          ],
          recommendation: `Use a non-negative numeric price and a 3-letter currency code such as USD or EUR. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};
