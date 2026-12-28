import type { AuditRule } from '@yoginetwork/contracts';
import {
  extendSchemaProfile,
  type SchemaProfilePatch,
  type SchemaValidationProfile,
} from '../profile.js';
import { GOOGLE_RICH_RESULTS_PROFILE } from '../default-profile.js';
import { invalidSyntaxRule } from './syntax.js';
import { missingContextRule, missingTypeRule, createUnrecognizedTypeRule } from './entity-core.js';
import { createInvalidPropertyValueRule } from './property-values.js';
import {
  createMissingRecommendedPropertiesRule,
  createMissingRequiredPropertiesRule,
} from './required-properties.js';
import { createInvalidUrlRule } from './urls.js';
import { conflictingEntityIdsRule, conflictingEntityPropertiesRule } from './conflicts.js';
import { brokenIdReferenceRule } from './references.js';
import { missingBreadcrumbSchemaRule, missingOrganizationSchemaRule } from './presence.js';
import { invalidBreadcrumbPositionsRule } from './breadcrumbs.js';
import { incompleteProductRule, invalidPriceRule } from './product.js';
import { incompleteArticleRule } from './article.js';
import { invalidDatesRule } from './dates.js';
import { invalidRatingsRule } from './ratings.js';
import { structuredDataConsistencyRule } from './consistency.js';

export {
  invalidSyntaxRule,
  missingContextRule,
  missingTypeRule,
  conflictingEntityIdsRule,
  conflictingEntityPropertiesRule,
  brokenIdReferenceRule,
  missingOrganizationSchemaRule,
  missingBreadcrumbSchemaRule,
  invalidBreadcrumbPositionsRule,
  incompleteProductRule,
  invalidPriceRule,
  incompleteArticleRule,
  invalidDatesRule,
  invalidRatingsRule,
  structuredDataConsistencyRule,
  createUnrecognizedTypeRule,
  createInvalidPropertyValueRule,
  createMissingRequiredPropertiesRule,
  createMissingRecommendedPropertiesRule,
  createInvalidUrlRule,
};

export interface SchemaRuleOptions {
  /** Fully replace the default validation profile. */
  profile?: SchemaValidationProfile;
  /** Extend a profile (defaults to the built-in Google rich-results profile). */
  profilePatch?: SchemaProfilePatch;
}

/** Builds all 20 schema rules with a resolved (versioned) validation profile. */
export function createSchemaRules(options: SchemaRuleOptions = {}): AuditRule[] {
  const base = options.profile ?? GOOGLE_RICH_RESULTS_PROFILE;
  const profile = extendSchemaProfile(base, options.profilePatch ?? {});
  return [
    invalidSyntaxRule,
    missingContextRule,
    missingTypeRule,
    createUnrecognizedTypeRule(profile),
    createInvalidPropertyValueRule(profile),
    createMissingRequiredPropertiesRule(profile),
    createMissingRecommendedPropertiesRule(profile),
    createInvalidUrlRule(profile),
    conflictingEntityIdsRule,
    conflictingEntityPropertiesRule,
    brokenIdReferenceRule,
    missingOrganizationSchemaRule,
    missingBreadcrumbSchemaRule,
    invalidBreadcrumbPositionsRule,
    incompleteProductRule,
    invalidPriceRule,
    incompleteArticleRule,
    invalidDatesRule,
    invalidRatingsRule,
    structuredDataConsistencyRule,
  ];
}

/** Default schema rules using GOOGLE_RICH_RESULTS_PROFILE. */
export const schemaRules: readonly AuditRule[] = createSchemaRules();
