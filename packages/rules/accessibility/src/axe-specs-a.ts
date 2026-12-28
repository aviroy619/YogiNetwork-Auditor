import type { AxeRuleSpec } from './axe-helpers.js';

export const CONTRAST_SPEC: AxeRuleSpec = {
  id: 'accessibility.insufficient-contrast',
  title: 'Insufficient text contrast',
  description: 'Text and background colours must provide enough contrast (WCAG 1.4.3).',
  axeRuleIds: ['color-contrast'],
  wcag: ['1.4.3'],
  recommendation: 'Increase the contrast between text and background colours.',
  tags: ['contrast', 'wcag-1.4.3'],
};

export const IMAGE_ALT_SPEC: AxeRuleSpec = {
  id: 'accessibility.missing-image-alternatives',
  title: 'Missing accessible image alternatives',
  description: 'Informative images need an accessible text alternative; decorative images should be marked as such.',
  axeRuleIds: ['image-alt', 'input-image-alt', 'area-alt', 'object-alt', 'role-img-alt', 'svg-img-alt'],
  wcag: ['1.1.1'],
  recommendation: 'Add meaningful alt text or mark decorative images explicitly.',
  tags: ['images', 'wcag-1.1.1'],
  overlapsWith: ['technical-seo.missing-image-alt'],
};

export const FORM_LABEL_SPEC: AxeRuleSpec = {
  id: 'accessibility.missing-form-labels',
  title: 'Missing accessible form labels',
  description: 'Form controls need programmatic labels.',
  axeRuleIds: ['label'],
  wcag: ['1.3.1', '3.3.2'],
  recommendation: 'Associate a label element (for/id) or aria-label with every control.',
  tags: ['forms', 'wcag-1.3.1'],
  overlapsWith: ['conversion.missing-form-field-label'],
};

export const BUTTON_NAME_SPEC: AxeRuleSpec = {
  id: 'accessibility.button-without-accessible-name',
  title: 'Buttons without accessible names',
  description: 'Buttons must expose an accessible name.',
  axeRuleIds: ['button-name', 'input-button-name'],
  wcag: ['4.1.2'],
  recommendation: 'Add visible text or aria-label/aria-labelledby to the button.',
  tags: ['buttons', 'wcag-4.1.2'],
};

export const LINK_NAME_SPEC: AxeRuleSpec = {
  id: 'accessibility.link-without-accessible-name',
  title: 'Links without accessible names',
  description: 'Links must expose an accessible name.',
  axeRuleIds: ['link-name'],
  wcag: ['2.4.4', '4.1.2'],
  recommendation: 'Add descriptive link text or an accessible name for icon links.',
  tags: ['links', 'wcag-2.4.4'],
  overlapsWith: ['technical-seo.empty-anchor-text'],
};

export const LANGUAGE_SPEC: AxeRuleSpec = {
  id: 'accessibility.missing-document-language',
  title: 'Missing document language',
  description: 'The HTML element must declare a language.',
  axeRuleIds: ['html-has-lang'],
  wcag: ['3.1.1'],
  recommendation: 'Add lang="…" to the html element.',
  tags: ['language', 'wcag-3.1.1'],
};

export const INVALID_LANGUAGE_SPEC: AxeRuleSpec = {
  id: 'accessibility.invalid-document-language',
  title: 'Invalid document language',
  description: 'The declared language must be a valid BCP 47 tag and match xml:lang where present.',
  axeRuleIds: ['html-lang-valid', 'html-xml-lang-mismatch'],
  wcag: ['3.1.1', '3.1.2'],
  recommendation: 'Use a valid language tag such as "en", "en-GB" or "de".',
  tags: ['language', 'wcag-3.1.1'],
};

export const DOCUMENT_TITLE_SPEC: AxeRuleSpec = {
  id: 'accessibility.missing-document-title',
  title: 'Missing document title',
  description: 'Pages must have a descriptive title element.',
  axeRuleIds: ['document-title'],
  wcag: ['2.4.2'],
  recommendation: 'Add a unique, descriptive title element.',
  tags: ['title', 'wcag-2.4.2'],
  overlapsWith: ['technical-seo.missing-title'],
};
