import type { Confidence } from '@yoginetwork/contracts';
import type { LocalSeoData, LocalSeoPage } from './types.js';
import { normalizeText } from './normalize.js';

export const DEFAULT_LOCATION_KEY = '__default__';

export function selectPrimaryPages(pages: readonly LocalSeoPage[]): LocalSeoPage[] {
  const primary = pages.filter((page) => page.isPrimary === true);
  return primary.length > 0 ? primary : pages.slice(0, 1);
}

/**
 * Groups pages that must show consistent business information.
 * When `business.multiLocation` is set, pages without a location id are ignored
 * because they cannot be attributed to a branch (prevents false positives).
 */
export function groupPagesForConsistency(data: LocalSeoData): LocalSeoPage[][] {
  const multiLocation = data.business?.multiLocation === true;
  const groups = new Map<string, LocalSeoPage[]>();
  for (const page of data.pages) {
    if (multiLocation && (page.locationId === undefined || page.locationId === null)) {
      continue;
    }
    const key = page.locationId === undefined || page.locationId === null
      ? DEFAULT_LOCATION_KEY
      : page.locationId;
    const bucket = groups.get(key);
    if (bucket === undefined) {
      groups.set(key, [page]);
    } else {
      bucket.push(page);
    }
  }
  return [...groups.values()].filter((group) => group.length > 1);
}

export interface Observation {
  page: LocalSeoPage;
  raw: string;
  normalized: string;
}

export function collectObservations(
  pages: readonly LocalSeoPage[],
  read: (page: LocalSeoPage) => string | null | undefined,
  normalize: (raw: string) => string = normalizeText,
): Observation[] {
  const observations: Observation[] = [];
  for (const page of pages) {
    const raw = read(page);
    if (raw === undefined || raw === null) {
      continue;
    }
    const normalized = normalize(raw);
    if (normalized === '') {
      continue;
    }
    observations.push({ page, raw, normalized });
  }
  return observations;
}

export interface InconsistentObservation extends Observation {
  expected: string;
}

export interface ConsistencyResult {
  mismatches: InconsistentObservation[];
  confidence: Confidence;
  locationGroups: number;
}

/**
 * Finds values that disagree within a location group.
 *
 * The most frequent value is treated as expected. On a tie the value seen on
 * the earliest page wins (deterministic), and confidence drops to "medium"
 * because no majority exists.
 */
export function findInconsistencies(
  data: LocalSeoData,
  read: (page: LocalSeoPage) => string | null | undefined,
  normalize: (raw: string) => string = normalizeText,
): ConsistencyResult | undefined {
  const groups = groupPagesForConsistency(data);
  const mismatches: InconsistentObservation[] = [];
  let tieFound = false;
  let comparedGroups = 0;

  for (const group of groups) {
    const observations = collectObservations(group, read, normalize);
    if (observations.length < 2) {
      continue;
    }
    const counts = new Map<string, { raw: string; count: number; firstIndex: number }>();
    observations.forEach((observation, index) => {
      const entry = counts.get(observation.normalized);
      if (entry === undefined) {
        counts.set(observation.normalized, {
          raw: observation.raw,
          count: 1,
          firstIndex: index,
        });
      } else {
        entry.count += 1;
      }
    });
    if (counts.size < 2) {
      continue;
    }
    comparedGroups += 1;
    const ranked = [...counts.entries()].sort(
      (a, b) => b[1].count - a[1].count || a[1].firstIndex - b[1].firstIndex,
    );
    const winner = ranked[0];
    if (winner === undefined) {
      continue;
    }
    const runnerUp = ranked[1];
    if (runnerUp !== undefined && runnerUp[1].count === winner[1].count) {
      tieFound = true;
    }
    for (const observation of observations) {
      if (observation.normalized !== winner[0]) {
        mismatches.push({ ...observation, expected: winner[1].raw });
      }
    }
  }

  if (comparedGroups === 0 || mismatches.length === 0) {
    return undefined;
  }
  return {
    mismatches,
    confidence: tieFound ? 'medium' : 'high',
    locationGroups: comparedGroups,
  };
}
