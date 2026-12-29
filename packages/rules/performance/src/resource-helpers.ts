import type { LighthouseAuditEvidence, LighthouseReportEvidence, ResourceEvidence } from './types.js';

export function findAudit(
  lighthouse: LighthouseReportEvidence | null | undefined,
  auditId: string,
): LighthouseAuditEvidence | undefined {
  return lighthouse?.audits?.[auditId] ?? undefined;
}

/** Static (non-document) resource types that are cacheable by default. */
export function isStaticResource(resource: ResourceEvidence): boolean {
  return resource.type === 'script'
    || resource.type === 'stylesheet'
    || resource.type === 'image'
    || resource.type === 'font'
    || resource.type === 'media';
}

/** True only when the collector actually read the resource's response headers. */
export function cacheHeadersReadable(resource: ResourceEvidence): boolean {
  return resource.headersRead === true;
}

/** Static resources whose Cache-Control could not be checked because their headers were not readable. */
export function countUnreadableCacheHeaders(resources: readonly ResourceEvidence[] | null | undefined): number {
  return (resources ?? []).filter((resource) => isStaticResource(resource) && !cacheHeadersReadable(resource)).length;
}

/**
 * Compressibility by content type. Fonts/images/media are already compressed
 * and are deliberately excluded to avoid false positives.
 */
export function isCompressibleResource(resource: ResourceEvidence): boolean {
  if (resource.type === 'font' || resource.type === 'image' || resource.type === 'media') {
    return false;
  }
  const contentType = (resource.contentType ?? '').trim().toLowerCase();
  if (contentType === '') {
    return false;
  }
  return contentType.startsWith('text/')
    || contentType === 'application/javascript'
    || contentType === 'application/json'
    || contentType === 'application/xml'
    || contentType === 'image/svg+xml';
}

/**
 * Compression state: undefined = encoding not collected (missing evidence);
 * null / "" / identity / none = collected and NOT compressed.
 */
export function isCompressed(encoding: string | null | undefined): boolean | undefined {
  if (encoding === undefined) {
    return undefined;
  }
  const normalized = (encoding ?? '').trim().toLowerCase();
  return normalized !== '' && normalized !== 'identity' && normalized !== 'none';
}

/** Parses max-age/s-maxage from Cache-Control (seconds). */
export function parseCacheLifetimeSeconds(cacheControl: string | null | undefined): number | undefined {
  if (cacheControl === undefined || cacheControl === null || cacheControl.trim() === '') {
    return undefined;
  }
  const match = /(?:^|,)\s*(?:s-maxage|max-age)\s*=\s*"?(\d+)"?/i.exec(cacheControl);
  if (match === null) {
    return undefined;
  }
  const value = Number.parseInt(match[1] ?? '', 10);
  return Number.isFinite(value) ? value : undefined;
}

/** no-store is an intentional opt-out and is respected by the caching rules. */
export function hasNoStore(cacheControl: string | null | undefined): boolean {
  return typeof cacheControl === 'string' && /(?:^|,)\s*no-store\b/i.test(cacheControl);
}
