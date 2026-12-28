import type { AuditRule } from '@yoginetwork/contracts';
import { createAxeMappedRule } from '../axe.js';
import {
  CONTRAST_SPEC,
  IMAGE_ALT_SPEC,
  FORM_LABEL_SPEC,
  BUTTON_NAME_SPEC,
  LINK_NAME_SPEC,
  LANGUAGE_SPEC,
  INVALID_LANGUAGE_SPEC,
  DOCUMENT_TITLE_SPEC,
} from '../axe-specs-a.js';
import {
  ARIA_ATTRIBUTE_SPEC,
  ARIA_ROLE_SPEC,
  ARIA_REQUIRED_SPEC,
  ARIA_REFERENCE_SPEC,
  DIALOG_NAME_SPEC,
  HEADING_STRUCTURE_SPEC,
  LANDMARK_STRUCTURE_SPEC,
  TABLE_HEADERS_SPEC,
  IFRAME_TITLE_SPEC,
} from '../axe-specs-b.js';
import { keyboardInaccessibleRule, keyboardTrapRule } from './keyboard.js';
import { missingFocusIndicatorRule, obscuredFocusRule } from './focus-visibility.js';
import { autoplayAudioRule, missingCaptionsRule } from './media.js';
import { zoomReflowRule } from './zoom.js';
import { flashingContentRule } from './flashing.js';

export const insufficientContrastRule = createAxeMappedRule(CONTRAST_SPEC);
export const missingImageAlternativesRule = createAxeMappedRule(IMAGE_ALT_SPEC);
export const missingFormLabelsRule = createAxeMappedRule(FORM_LABEL_SPEC);
export const buttonWithoutNameRule = createAxeMappedRule(BUTTON_NAME_SPEC);
export const linkWithoutNameRule = createAxeMappedRule(LINK_NAME_SPEC);
export const missingDocumentLanguageRule = createAxeMappedRule(LANGUAGE_SPEC);
export const invalidDocumentLanguageRule = createAxeMappedRule(INVALID_LANGUAGE_SPEC);
export const missingDocumentTitleRule = createAxeMappedRule(DOCUMENT_TITLE_SPEC);
export const invalidAriaAttributeRule = createAxeMappedRule(ARIA_ATTRIBUTE_SPEC);
export const invalidAriaRoleRule = createAxeMappedRule(ARIA_ROLE_SPEC);
export const missingRequiredAriaAttributeRule = createAxeMappedRule(ARIA_REQUIRED_SPEC);
export const invalidAriaReferenceRule = createAxeMappedRule(ARIA_REFERENCE_SPEC);
export const missingDialogNameRule = createAxeMappedRule(DIALOG_NAME_SPEC);
export const invalidHeadingStructureRule = createAxeMappedRule(HEADING_STRUCTURE_SPEC);
export const missingLandmarkStructureRule = createAxeMappedRule(LANDMARK_STRUCTURE_SPEC);
export const inaccessibleTableHeadersRule = createAxeMappedRule(TABLE_HEADERS_SPEC);
export const missingIframeTitleRule = createAxeMappedRule(IFRAME_TITLE_SPEC);

export {
  keyboardInaccessibleRule,
  keyboardTrapRule,
  missingFocusIndicatorRule,
  obscuredFocusRule,
  missingCaptionsRule,
  autoplayAudioRule,
  zoomReflowRule,
  flashingContentRule,
  createAxeMappedRule,
};

/** All 25 accessibility rules in blueprint order. */
export const accessibilityRules: readonly AuditRule[] = [
  insufficientContrastRule,
  missingImageAlternativesRule,
  missingFormLabelsRule,
  buttonWithoutNameRule,
  linkWithoutNameRule,
  missingDocumentLanguageRule,
  invalidDocumentLanguageRule,
  missingDocumentTitleRule,
  invalidAriaAttributeRule,
  invalidAriaRoleRule,
  missingRequiredAriaAttributeRule,
  invalidAriaReferenceRule,
  keyboardInaccessibleRule,
  keyboardTrapRule,
  missingFocusIndicatorRule,
  obscuredFocusRule,
  missingDialogNameRule,
  invalidHeadingStructureRule,
  missingLandmarkStructureRule,
  inaccessibleTableHeadersRule,
  missingIframeTitleRule,
  missingCaptionsRule,
  autoplayAudioRule,
  zoomReflowRule,
  flashingContentRule,
];
