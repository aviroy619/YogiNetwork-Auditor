import type { AuditRule } from '@yoginetwork/contracts';
import { type PerformanceConfig, resolvePerformanceConfig } from '../config.js';
import { createRedirectOverheadRule, createSlowServerResponseRule } from './server.js';
import { missingCompressionRule } from './compression.js';
import { createShortCacheLifetimeRule, missingCachingRule } from './caching.js';
import {
  createExcessiveCssRule,
  createExcessiveJavaScriptRule,
  createTotalPageWeightRule,
} from './resources.js';
import { createExcessiveImageBytesRule, createExcessiveRequestsRule } from './network-limits.js';
import { createSlowThirdPartyRule } from './third-party.js';
import { createOversizedImagesRule, missingImageDimensionsRule } from './images.js';
import {
  createHighSpeedIndexRule,
  createHighTbtRule,
  createPoorClsRule,
  createPoorLcpRule,
  createSlowFcpRule,
} from './lab-metrics.js';
import { createLowLighthouseScoreRule, createPoorInpRule } from './metrics-extra.js';
import {
  createUnusedCssRule,
  createUnusedJavaScriptRule,
  renderBlockingRule,
} from './lighthouse.js';
import { createLongTasksRule, createMainThreadWorkRule } from './lighthouse-work.js';
import { inefficientFontLoadingRule } from './fonts.js';
import { createDomSizeRule, delayedLcpDiscoveryRule } from './lcp-dom.js';

export {
  missingCompressionRule,
  missingCachingRule,
  missingImageDimensionsRule,
  renderBlockingRule,
  inefficientFontLoadingRule,
  delayedLcpDiscoveryRule,
  createSlowServerResponseRule,
  createRedirectOverheadRule,
  createShortCacheLifetimeRule,
  createTotalPageWeightRule,
  createExcessiveJavaScriptRule,
  createExcessiveCssRule,
  createExcessiveImageBytesRule,
  createExcessiveRequestsRule,
  createSlowThirdPartyRule,
  createOversizedImagesRule,
  createPoorLcpRule,
  createPoorClsRule,
  createHighTbtRule,
  createSlowFcpRule,
  createHighSpeedIndexRule,
  createLowLighthouseScoreRule,
  createPoorInpRule,
  createUnusedJavaScriptRule,
  createUnusedCssRule,
  createMainThreadWorkRule,
  createLongTasksRule,
  createDomSizeRule,
};

/** Builds all 28 performance rules with resolved thresholds. */
export function createPerformanceRules(
  overrides: Partial<PerformanceConfig> = {},
): AuditRule[] {
  const config = resolvePerformanceConfig(overrides);
  return [
    createSlowServerResponseRule(config),
    missingCompressionRule,
    missingCachingRule,
    createShortCacheLifetimeRule(config),
    createRedirectOverheadRule(config),
    createTotalPageWeightRule(config),
    createExcessiveJavaScriptRule(config),
    createExcessiveCssRule(config),
    createExcessiveImageBytesRule(config),
    createExcessiveRequestsRule(config),
    createSlowThirdPartyRule(config),
    createOversizedImagesRule(config),
    missingImageDimensionsRule,
    createPoorLcpRule(config),
    createPoorClsRule(config),
    createHighTbtRule(config),
    createSlowFcpRule(config),
    createHighSpeedIndexRule(config),
    createLowLighthouseScoreRule(config),
    createPoorInpRule(config),
    renderBlockingRule,
    createUnusedJavaScriptRule(config),
    createUnusedCssRule(config),
    createMainThreadWorkRule(config),
    createLongTasksRule(config),
    inefficientFontLoadingRule,
    delayedLcpDiscoveryRule,
    createDomSizeRule(config),
  ];
}

/** Default performance rules (default thresholds). */
export const performanceRules: readonly AuditRule[] = createPerformanceRules();
