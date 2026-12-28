import type { CheerioAPI } from 'cheerio';
import type { SchemaEntity, SchemaPageType } from '@yoginetwork/rules-schema';
import type {
  ConversionPageType,
  FormEvidence,
  FormFieldEvidence,
  LinkEvidence,
  SubmitButtonEvidence,
  TrustSignalsEvidence,
} from '@yoginetwork/rules-conversion';
import { isPrivacyLink } from '@yoginetwork/rules-conversion';
import type { CtaExtractionEvidence, FormExtractionEvidence } from './types.js';
import { describeSelector, normalizeWhitespace, uniqueStrings } from './text.js';

const CTA_TEXT = /(book|buy|order|quote|call|contact|get started|sign up|subscribe|request|schedule|download|shop|enquire|inquire|get a quote|free consultation)/i;
const CTA_CLASS = /(^|[\s_-])(cta|btn|button)([\s_-]|$)|(primary|hero)/i;
const PRIMARY_CLASS = /(primary|main-cta|cta-primary|btn-primary|button-primary)/i;

function fieldLabel($: CheerioAPI, $field: ReturnType<CheerioAPI>): string | null {
  const id = $field.attr('id');
  if (id !== undefined && id.trim() !== '') {
    const label = $(`label[for="${id.trim()}"]`).first().text();
    if (normalizeWhitespace(label) !== '') {
      return normalizeWhitespace(label);
    }
  }
  const wrapping = $field.parents('label').first().text();
  if (normalizeWhitespace(wrapping) !== '') {
    return normalizeWhitespace(wrapping);
  }
  return null;
}

function resolveLabelledBy($: CheerioAPI, value: string | undefined): string | null {
  if (value === undefined) {
    return null;
  }
  const parts: string[] = [];
  for (const id of value.split(/\s+/)) {
    const text = normalizeWhitespace($(`#${id.replace(/([^\w-])/g, '\\$1')}`).text());
    if (text !== '') {
      parts.push(text);
    }
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

function formPurpose($form: ReturnType<CheerioAPI>, fields: readonly FormFieldEvidence[]): FormEvidence['purpose'] {
  const action = ($form.attr('action') ?? '').toLowerCase();
  const text = normalizeWhitespace($form.text()).toLowerCase();
  const types = new Set(fields.map((field) => (field.type ?? '').toLowerCase()));
  if (types.has('search')) {
    return 'search';
  }
  if (types.has('password')) {
    return 'login';
  }
  if (types.has('cc-number') || action.includes('checkout') || text.includes('payment')) {
    return 'checkout';
  }
  const names = fields.map((field) => `${field.name ?? ''} ${field.id ?? ''}`.toLowerCase()).join(' ');
  if (action.includes('contact') || names.includes('message') || types.has('textarea') || text.includes('contact us')) {
    return 'contact';
  }
  if (types.has('email') && (text.includes('newsletter') || text.includes('subscribe'))) {
    return 'newsletter';
  }
  return 'other';
}

export function extractForms(
  $: CheerioAPI,
  pageLinks: readonly LinkEvidence[],
): FormExtractionEvidence[] {
  const forms: FormExtractionEvidence[] = [];
  $('form').each((index, element) => {
    const $form = $(element);
    const fields: FormFieldEvidence[] = [];
    $form.find('input, select, textarea').each((_, fieldElement) => {
      const $field = $(fieldElement);
      const tag = fieldElement.tagName.toLowerCase();
      const type = tag === 'input' ? ($field.attr('type') ?? 'text').toLowerCase() : tag;
      if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) {
        return;
      }
      const id = $field.attr('id')?.trim() ?? '';
      const label = fieldLabel($, $field);
      const ariaLabel = $field.attr('aria-label')?.trim() ?? null;
      const ariaLabelledBy = $field.attr('aria-labelledby')?.trim() ?? null;
      const resolvedLabelledBy = resolveLabelledBy($, ariaLabelledBy ?? undefined);
      const required = $field.attr('required') !== undefined;
      const ariaRequired = $field.attr('aria-required') === 'true';
      const labelText = `${label ?? ''} ${ariaLabel ?? ''} ${resolvedLabelledBy ?? ''}`;
      fields.push({
        name: $field.attr('name')?.trim() || undefined,
        id: id === '' ? undefined : id,
        type,
        label: label ?? resolvedLabelledBy,
        ariaLabel,
        ariaLabelledBy,
        placeholder: $field.attr('placeholder')?.trim() ?? null,
        required,
        ariaRequired,
        requiredIndicator: required
          ? labelText.includes('*') || /\brequired\b/i.test(labelText)
          : undefined,
        collectsPersonalData: type === 'email' || type === 'tel' || type === 'password' ? true : undefined,
      });
    });

    const $submit = $form
      .find('button[type="submit"], button:not([type]), input[type="submit"], input[type="image"]')
      .first();
    let submitButton: SubmitButtonEvidence | null = null;
    if ($submit.length > 0) {
      const valueAttr = $submit.attr('value');
      const labelAttr = $submit.attr('aria-label') ?? '';
      const rawSubmitText = valueAttr !== undefined && valueAttr.trim() !== ''
        ? valueAttr
        : $submit.text().trim() !== ''
          ? $submit.text()
          : labelAttr;
      const text = normalizeWhitespace(rawSubmitText);
      submitButton = {
        text: text === '' ? '(unlabelled submit)' : text,
        selector: describeSelector(
          $submit.is('input') ? 'input' : 'button',
          $submit.attr('id') ?? null,
          $submit.attr('class') ?? null,
        ),
        visible: undefined,
        disabled: $submit.attr('disabled') !== undefined,
      };
    }

    const purpose = formPurpose($form, fields);
    forms.push({
      form: {
        selector: `${describeSelector('form', $form.attr('id') ?? null, $form.attr('class') ?? null)}:${index + 1}`,
        purpose,
        fields,
        submitButton,
        privacyPolicyLinkPresent: pageLinks.some((link) => isPrivacyLink(link)),
      },
      submitButton,
      confidence: 'high',
    });
  });
  return forms;
}

/** Static CTA candidates. Visibility and dominance are not measurable without a browser. */
export function extractCtas($: CheerioAPI): CtaExtractionEvidence[] {
  const ctas: CtaExtractionEvidence[] = [];
  $('a[href], button, [role="button"]').each((_, element) => {
    const $element = $(element);
    const tag = element.tagName.toLowerCase();
    const text = normalizeWhitespace($element.text() || $element.attr('value') || '');
    const id = $element.attr('id') ?? '';
    const className = $element.attr('class') ?? '';
    const markerText = `${id} ${className} ${normalizeWhitespace($element.text())}`;
    const isButton = tag === 'button' || $element.attr('role') === 'button';
    const candidate = isButton || CTA_CLASS.test(markerText) || CTA_TEXT.test(text);
    if (!candidate || (text === '' && $element.attr('aria-label') === undefined)) {
      return;
    }
    ctas.push({
      selector: describeSelector(tag, $element.attr('id') ?? null, $element.attr('class') ?? null),
      text: text === '' ? normalizeWhitespace($element.attr('aria-label') ?? '') : text,
      href: $element.attr('href')?.trim() ?? null,
      primary: $element.attr('data-primary') === 'true' || PRIMARY_CLASS.test(`${id} ${className}`),
      confidence: 'medium',
      visibility: undefined,
    });
  });
  if (ctas.length === 1) {
    const only = ctas[0];
    if (only !== undefined) {
      only.primary = true;
    }
  }
  return ctas.slice(0, 25);
}

export function extractTrustSignals(
  $: CheerioAPI,
  mainText: string,
  entities: readonly SchemaEntity[],
): TrustSignalsEvidence {
  const text = mainText.toLowerCase();
  const altText = $('img[alt]').map((_, element) => $(element).attr('alt') ?? '').get().join(' ').toLowerCase();
  const types = new Set(entities.flatMap((entity) => (entity.types ?? []).map((type) => type.toLowerCase())));
  return {
    testimonials: /\btestimonials?\b/i.test(text),
    reviews: types.has('review') || types.has('aggregaterating') || /\breviews?\b/i.test(text),
    certifications: /certified|certification|accredited|award[- ]winning/i.test(text),
    guarantees: /guarantee|money[- ]back|warranty/i.test(text),
    paymentIcons: /visa|mastercard|amex|american express|paypal|stripe|apple pay|google pay/i.test(`${altText} ${text}`),
  };
}

const PRICE_PATTERN = /(?:[$€£¥]\s?\d[\d.,]*)|(?:\d[\d.,]*\s?(?:USD|EUR|GBP|CHF|AUD|CAD))/g;

export function extractPricing(mainText: string, entities: readonly SchemaEntity[]): { hasPrices: boolean; priceCount: number } {
  const matches = mainText.match(PRICE_PATTERN) ?? [];
  const offerPrices = entities.filter((entity) =>
    (entity.types ?? []).some((type) => type.toLowerCase() === 'offer'),
  ).filter((entity) => entity.properties?.['price'] !== undefined).length;
  const priceCount = uniqueStrings(matches).length + offerPrices;
  return { hasPrices: priceCount > 0, priceCount };
}

const ARTICLE_TYPES = new Set(['article', 'newsarticle', 'blogposting']);

export function classifyPage(
  pageUrl: string,
  entities: readonly SchemaEntity[],
): { conversion: ConversionPageType; schema: SchemaPageType; confidence: 'medium' } {
  let path = '/';
  try {
    path = new URL(pageUrl).pathname.toLowerCase();
  } catch {
    path = pageUrl.toLowerCase();
  }
  const types = new Set(entities.flatMap((entity) => (entity.types ?? []).map((type) => type.toLowerCase())));
  const isHome = path === '/' || path === '' || /^\/index\.(html?|php|aspx)$/.test(path);
  const hasArticle = [...types].some((type) => ARTICLE_TYPES.has(type));
  const hasProduct = types.has('product');
  const contact = /\/contact|\/kontakt|\/contacto|\/contatti/.test(path);
  const pricing = /\/pricing|\/plans|\/tarif|\/preise/.test(path);
  const about = /\/about|\/ueber-uns|\/empresa|\/chi-siamo/.test(path);
  const category = /\/category|\/collections|\/categorias/.test(path);
  const content = /\/blog|\/news|\/article|\/insights/.test(path);
  const commercial = /\/services|\/service|\/products?|\/shop|\/store|\/solutions|\/book|\/quote/.test(path);

  const schema: SchemaPageType = isHome
    ? 'home'
    : contact
      ? 'contact'
      : about
        ? 'about'
        : hasProduct
          ? 'product'
          : hasArticle
            ? 'article'
            : category
              ? 'category'
              : 'other';

  const conversion: ConversionPageType = contact
    ? 'contact'
    : pricing
      ? 'pricing'
      : hasArticle || content
        ? 'content'
        : isHome || commercial || hasProduct
          ? 'commercial'
          : 'other';

  return { conversion, schema, confidence: 'medium' };
}
