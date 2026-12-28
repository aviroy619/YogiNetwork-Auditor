import type { AuditRule } from '@yoginetwork/contracts';
import { type TechnicalSeoConfig, resolveTechnicalSeoConfig } from '../config.js';
import { missingTitleRule, emptyTitleRule } from './title-basic.js';
import { createShortTitleRule, createLongTitleRule } from './title-length.js';
import { duplicateTitlesRule, duplicateMetaDescriptionsRule } from './duplicates-metadata.js';
import {
  missingMetaDescriptionRule,
  createShortMetaDescriptionRule,
  createLongMetaDescriptionRule,
} from './description.js';
import { missingH1Rule, multipleH1Rule } from './headings-basic.js';
import { emptyHeadingsRule, brokenHeadingHierarchyRule } from './heading-structure.js';
import { duplicateH1Rule } from './duplicate-h1.js';
import { createThinContentRule, duplicateMainContentRule } from './content.js';
import { unexpectedNoindexRule, blockedByRobotsRule, conflictingRobotsRule } from './robots.js';
import {
  indexableNonCanonicalRule,
  missingCanonicalRule,
  invalidCanonicalRule,
} from './canonical-basic.js';
import { canonicalToFailedUrlRule, canonicalToNoindexRule } from './canonical-targets.js';
import { canonicalChainOrLoopRule } from './canonical-chains.js';
import { brokenInternalLinksRule, brokenExternalLinksRule, emptyAnchorTextRule } from './links.js';
import { internalLinkToRedirectRule } from './redirected-links.js';
import {
  createRedirectChainRule,
  redirectLoopRule,
  httpsToHttpRedirectRule,
} from './redirects.js';
import { createOrphanPagesRule, createExcessiveCrawlDepthRule } from './crawl.js';
import { httpClientErrorRule, httpServerErrorRule, soft404Rule } from './http.js';
import { mixedContentRule } from './mixed-content.js';
import { inconsistentTrailingSlashRule } from './url-variants.js';
import { missingImageAltRule, brokenImagesRule } from './images.js';
import { sitemapFailedUrlsRule, sitemapNoindexUrlsRule } from './sitemap-basic.js';
import { sitemapNonCanonicalUrlsRule, sitemapMissingPagesRule } from './sitemap-pages.js';

export {
  missingTitleRule,
  emptyTitleRule,
  createShortTitleRule,
  createLongTitleRule,
  duplicateTitlesRule,
  missingMetaDescriptionRule,
  createShortMetaDescriptionRule,
  createLongMetaDescriptionRule,
  duplicateMetaDescriptionsRule,
  missingH1Rule,
  multipleH1Rule,
  emptyHeadingsRule,
  brokenHeadingHierarchyRule,
  duplicateH1Rule,
  createThinContentRule,
  duplicateMainContentRule,
  unexpectedNoindexRule,
  blockedByRobotsRule,
  conflictingRobotsRule,
  indexableNonCanonicalRule,
  missingCanonicalRule,
  invalidCanonicalRule,
  canonicalToFailedUrlRule,
  canonicalToNoindexRule,
  canonicalChainOrLoopRule,
  brokenInternalLinksRule,
  brokenExternalLinksRule,
  emptyAnchorTextRule,
  internalLinkToRedirectRule,
  createRedirectChainRule,
  redirectLoopRule,
  createOrphanPagesRule,
  createExcessiveCrawlDepthRule,
  httpClientErrorRule,
  httpServerErrorRule,
  soft404Rule,
  mixedContentRule,
  httpsToHttpRedirectRule,
  inconsistentTrailingSlashRule,
  missingImageAltRule,
  brokenImagesRule,
  sitemapFailedUrlsRule,
  sitemapNoindexUrlsRule,
  sitemapNonCanonicalUrlsRule,
  sitemapMissingPagesRule,
};

/** Builds all 45 technical SEO rules with the given threshold overrides. */
export function createTechnicalSeoRules(
  overrides: Partial<TechnicalSeoConfig> = {},
): AuditRule[] {
  const config = resolveTechnicalSeoConfig(overrides);
  return [
    missingTitleRule,
    emptyTitleRule,
    createShortTitleRule(config),
    createLongTitleRule(config),
    duplicateTitlesRule,
    missingMetaDescriptionRule,
    createShortMetaDescriptionRule(config),
    createLongMetaDescriptionRule(config),
    duplicateMetaDescriptionsRule,
    missingH1Rule,
    multipleH1Rule,
    emptyHeadingsRule,
    brokenHeadingHierarchyRule,
    duplicateH1Rule,
    createThinContentRule(config),
    duplicateMainContentRule,
    unexpectedNoindexRule,
    blockedByRobotsRule,
    conflictingRobotsRule,
    indexableNonCanonicalRule,
    missingCanonicalRule,
    invalidCanonicalRule,
    canonicalToFailedUrlRule,
    canonicalToNoindexRule,
    canonicalChainOrLoopRule,
    brokenInternalLinksRule,
    brokenExternalLinksRule,
    internalLinkToRedirectRule,
    createRedirectChainRule(config),
    redirectLoopRule,
    createOrphanPagesRule(config),
    createExcessiveCrawlDepthRule(config),
    emptyAnchorTextRule,
    httpClientErrorRule,
    httpServerErrorRule,
    soft404Rule,
    mixedContentRule,
    httpsToHttpRedirectRule,
    inconsistentTrailingSlashRule,
    missingImageAltRule,
    brokenImagesRule,
    sitemapFailedUrlsRule,
    sitemapNoindexUrlsRule,
    sitemapNonCanonicalUrlsRule,
    sitemapMissingPagesRule,
  ];
}

/** Default technical SEO rules (default thresholds). */
export const technicalSeoRules: readonly AuditRule[] = createTechnicalSeoRules();
