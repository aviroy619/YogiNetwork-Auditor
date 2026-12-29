import type { AuditRule, FindingInput } from '@yoginetwork/contracts';
import type { PerformanceConfig } from '../config.js';
import { getPerformanceData } from '../input.js';
import { cacheHeadersReadable, hasNoStore, isStaticResource, parseCacheLifetimeSeconds } from '../resource-helpers.js';
import {
  MANUAL_NOTE,
  attributeEvidence,
  metricEvidence,
  referenceEvidence,
  textEvidence,
} from '../evidence.js';

/** Rule 3: static resources without any Cache-Control header. */
export const missingCachingRule: AuditRule = {
  id: 'performance.missing-caching',
  title: 'Missing caching headers on static resources',
  description: 'Static assets should declare a Cache-Control policy. Intentional no-store is respected. Only resources whose response headers were actually read are judged.',
  category: 'performance',
  defaultSeverity: 'low',
  tags: ['performance', 'caching'],
  evaluate(context) {
    const data = getPerformanceData(context);
    if (data === undefined) {
      return [];
    }
    const findings: FindingInput[] = [];
    for (const page of data.pages) {
      if (page.resources === undefined || page.resources === null) {
        continue;
      }
      page.resources.forEach((resource, index) => {
        // Headers not read (Resource Timing, cross-origin, opaque, no response): unavailable, never a finding.
        if (!isStaticResource(resource) || !cacheHeadersReadable(resource)) {
          return;
        }
        const cacheControl = resource.cacheControl;
        if (cacheControl === undefined) {
          return;
        }
        if (hasNoStore(cacheControl)) {
          return;
        }
        const present = typeof cacheControl === 'string' && cacheControl.trim() !== '';
        if (present) {
          return;
        }
        findings.push({
          title: 'Static resource has no Cache-Control header',
          description: `The ${resource.type} ${resource.url} on ${page.url} has no Cache-Control header, so browsers cannot reuse it efficiently.`,
          key: `${page.url}#cache-${index + 1}`,
          location: page.url,
          evidence: [
            referenceEvidence('Page', page.url),
            attributeEvidence('Resource', resource.url),
            textEvidence('Resource type', resource.type),
            textEvidence('Cache-Control', cacheControl === null ? '(missing header)' : '(empty)'),
          ],
          recommendation: `Add a Cache-Control header suited to the asset type, unless serving it uncached is intentional. ${MANUAL_NOTE}`,
        });
      });
    }
    return findings;
  },
};

/** Rule 4: static resources with a short (or implicit) cache lifetime. */
export function createShortCacheLifetimeRule(config: PerformanceConfig): AuditRule {
  return {
    id: 'performance.short-cache-lifetime',
    title: 'Short static resource cache lifetime',
    description: 'Static assets benefit from a cache lifetime of at least the configured number of days.',
    category: 'performance',
    defaultSeverity: 'low',
    tags: ['performance', 'caching'],
    evaluate(context) {
      const data = getPerformanceData(context);
      if (data === undefined) {
        return [];
      }
      const findings: FindingInput[] = [];
      const minSeconds = config.minCacheLifetimeDays * 86_400;
      for (const page of data.pages) {
        if (page.resources === undefined || page.resources === null) {
          continue;
        }
        page.resources.forEach((resource, index) => {
          if (!isStaticResource(resource)) {
            return;
          }
          const cacheControl = resource.cacheControl;
          if (typeof cacheControl !== 'string' || cacheControl.trim() === '' || hasNoStore(cacheControl)) {
            return;
          }
          const lifetime = parseCacheLifetimeSeconds(cacheControl);
          if (lifetime !== undefined && lifetime >= minSeconds) {
            return;
          }
          findings.push({
            title: lifetime === undefined
              ? 'Static resource has no explicit cache lifetime'
              : 'Static resource cache lifetime is short',
            description: lifetime === undefined
              ? `The Cache-Control header for ${resource.url} declares no max-age, so the browser cannot cache it for long.`
              : `${resource.url} is cacheable for ${Math.round(lifetime / 86_400)} day(s), below the configured ${config.minCacheLifetimeDays} days.`,
            classification: 'heuristic',
            confidence: 'high',
            key: `${page.url}#cache-lifetime-${index + 1}`,
            location: page.url,
            evidence: [
              referenceEvidence('Page', page.url),
              attributeEvidence('Resource', resource.url),
              textEvidence('Cache-Control', cacheControl),
              metricEvidence('Configured minimum (days)', String(config.minCacheLifetimeDays)),
            ],
            recommendation: `Use a longer max-age for immutable assets (often a hash in the filename). This is a heuristic, not a hard requirement. ${MANUAL_NOTE}`,
          });
        });
      }
      return findings;
    },
  };
}
