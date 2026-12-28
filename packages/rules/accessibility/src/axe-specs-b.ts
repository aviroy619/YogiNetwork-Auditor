import type { AxeRuleSpec } from './axe-helpers.js';

export const ARIA_ATTRIBUTE_SPEC: AxeRuleSpec = {
  id: 'accessibility.invalid-aria-attribute',
  title: 'Invalid ARIA attributes',
  description: 'ARIA attributes must be known and allowed on the element.',
  axeRuleIds: ['aria-valid-attr', 'aria-allowed-attr', 'aria-prohibited-attr'],
  wcag: ['4.1.2'],
  recommendation: 'Remove or correct unsupported ARIA attributes.',
  tags: ['aria', 'wcag-4.1.2'],
};

export const ARIA_ROLE_SPEC: AxeRuleSpec = {
  id: 'accessibility.invalid-aria-role',
  title: 'Invalid ARIA roles',
  description: 'Role values must be valid and allowed for the element.',
  axeRuleIds: ['aria-roles', 'aria-allowed-role'],
  wcag: ['4.1.2'],
  recommendation: 'Use a valid role that matches the element semantics.',
  tags: ['aria', 'wcag-4.1.2'],
};

export const ARIA_REQUIRED_SPEC: AxeRuleSpec = {
  id: 'accessibility.missing-required-aria-attribute',
  title: 'Missing required ARIA attributes',
  description: 'ARIA roles require their mandatory attributes, children and parents.',
  axeRuleIds: ['aria-required-attr', 'aria-required-children', 'aria-required-parent'],
  wcag: ['4.1.2'],
  recommendation: 'Add the attributes and structural relationships the role requires.',
  tags: ['aria', 'wcag-4.1.2'],
};

export const ARIA_REFERENCE_SPEC: AxeRuleSpec = {
  id: 'accessibility.invalid-aria-reference',
  title: 'Invalid ARIA references',
  description: 'ARIA ID references and attribute values must resolve and be valid.',
  axeRuleIds: ['aria-valid-attr-value'],
  wcag: ['4.1.2'],
  recommendation: 'Point ARIA references at existing element IDs with valid values.',
  tags: ['aria', 'wcag-4.1.2'],
};

export const DIALOG_NAME_SPEC: AxeRuleSpec = {
  id: 'accessibility.missing-dialog-name',
  title: 'Missing accessible dialog names',
  description: 'Dialogs must have an accessible name.',
  axeRuleIds: ['aria-dialog-name'],
  wcag: ['4.1.2'],
  recommendation: 'Give the dialog an aria-label or aria-labelledby reference.',
  tags: ['dialogs', 'wcag-4.1.2'],
};

export const HEADING_STRUCTURE_SPEC: AxeRuleSpec = {
  id: 'accessibility.invalid-heading-structure',
  title: 'Invalid heading structure',
  description: 'Heading order should be logical and headings must not be empty.',
  axeRuleIds: ['heading-order', 'empty-heading'],
  wcag: ['1.3.1', '2.4.6'],
  recommendation: 'Use sequential heading levels and give every heading content.',
  tags: ['headings', 'wcag-1.3.1'],
  overlapsWith: ['technical-seo.broken-heading-hierarchy'],
};

export const LANDMARK_STRUCTURE_SPEC: AxeRuleSpec = {
  id: 'accessibility.missing-landmark-structure',
  title: 'Missing landmark structure',
  description: 'Content should be organised with regions and a main landmark.',
  axeRuleIds: ['region', 'landmark-one-main', 'landmark-unique'],
  wcag: ['1.3.1', '2.4.1'],
  recommendation: 'Wrap page content in landmarks (main, nav, header, footer).',
  tags: ['landmarks', 'wcag-1.3.1'],
};

export const TABLE_HEADERS_SPEC: AxeRuleSpec = {
  id: 'accessibility.inaccessible-table-headers',
  title: 'Inaccessible table headers',
  description: 'Data tables need headers associated with their cells.',
  axeRuleIds: ['th-has-data-cells', 'td-headers-attr', 'empty-table-header'],
  wcag: ['1.3.1'],
  recommendation: 'Use th elements with scope or headers attributes that reference real cells.',
  tags: ['tables', 'wcag-1.3.1'],
};

export const IFRAME_TITLE_SPEC: AxeRuleSpec = {
  id: 'accessibility.missing-iframe-title',
  title: 'Missing iframe titles',
  description: 'Frames need a title that describes their content.',
  axeRuleIds: ['frame-title'],
  wcag: ['2.4.1', '4.1.2'],
  recommendation: 'Add a descriptive title attribute to each iframe.',
  tags: ['frames', 'wcag-2.4.1'],
  overlapsWith: ['technical-seo.missing-iframe-title'],
};
