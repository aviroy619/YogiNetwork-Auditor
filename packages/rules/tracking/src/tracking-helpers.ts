import type { TrackingConfig, TrackingProviderPattern } from './config.js';
import type {
  PageTrackingEvidence,
  TrackingData,
  TrackingProviderDefinition,
  TrackingTagEvidence,
} from './types.js';
import { isActiveState } from './evidence.js';

export interface TagWithPage {
  page: PageTrackingEvidence;
  tag: TrackingTagEvidence;
  index: number;
}

export function tagsCollected(page: PageTrackingEvidence): boolean {
  return page.tags !== undefined && page.tags !== null;
}

export function allTags(pages: readonly PageTrackingEvidence[]): TagWithPage[] {
  return pages.flatMap((page) => (page.tags ?? []).map((tag, index) => ({ page, tag, index })));
}

export function activeTagsFor(
  page: PageTrackingEvidence,
  providerId?: string,
): TrackingTagEvidence[] {
  return (page.tags ?? []).filter(
    (tag) => (providerId === undefined || tag.provider === providerId) && isActiveState(tag.state),
  );
}

export function providerActivityInPage(page: PageTrackingEvidence, providerId: string): boolean {
  if (activeTagsFor(page, providerId).length > 0) {
    return true;
  }
  return (page.requests ?? []).some((request) => request.provider === providerId);
}

/** Merges the configured provider catalogue with provider definitions supplied by evidence. */
export function resolveProviders(
  config: TrackingConfig,
  data?: TrackingData,
): TrackingProviderPattern[] {
  const byId = new Map<string, TrackingProviderPattern>(
    config.providers.map((provider) => [provider.id, provider]),
  );
  for (const provider of (data?.providers ?? []) as readonly TrackingProviderDefinition[]) {
    const existing = byId.get(provider.id);
    byId.set(provider.id, {
      id: provider.id,
      name: provider.name,
      type: provider.type,
      identifierPattern: provider.identifierPattern ?? existing?.identifierPattern ?? null,
    });
  }
  return [...byId.values()];
}

export function compilePattern(pattern: string | null | undefined): RegExp | undefined {
  if (pattern === null || pattern === undefined || pattern.trim() === '') {
    return undefined;
  }
  try {
    return new RegExp(pattern, 'i');
  } catch {
    return undefined;
  }
}

export function providerIdsByType(
  providers: readonly TrackingProviderPattern[],
  type: TrackingProviderPattern['type'],
): Set<string> {
  return new Set(providers.filter((provider) => provider.type === type).map((provider) => provider.id));
}

export function normalizePageUrl(url: string): string {
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed, 'https://relative.invalid');
    return `${parsed.protocol}//${parsed.host}${parsed.pathname.replace(/\/+$/, '')}`.toLowerCase();
  } catch {
    return trimmed.toLowerCase();
  }
}

export function observedEventNames(pages: readonly PageTrackingEvidence[]): string[] {
  const names: string[] = [];
  for (const page of pages) {
    for (const event of page.conversionEvents ?? []) {
      names.push(event.name);
    }
    for (const request of page.requests ?? []) {
      for (const event of request.events ?? []) {
        names.push(event);
      }
    }
  }
  return names;
}
