/** Configurable thresholds for the technical SEO rules. */
export interface TechnicalSeoConfig {
  /** Below this many characters a title is flagged as short (heuristic). */
  titleMinLength: number;
  /** Above this many characters a title is flagged as long (heuristic). */
  titleMaxLength: number;
  /** Below this many characters a meta description is flagged as short. */
  metaDescriptionMinLength: number;
  /** Above this many characters a meta description is flagged as long. */
  metaDescriptionMaxLength: number;
  /** Pages with fewer visible words are flagged as potentially thin. */
  thinContentWordCount: number;
  /** Pages deeper than this in the crawl graph are flagged. */
  maxCrawlDepth: number;
  /** More hops than this is a redirect chain (1 redirect is valid). */
  maxRedirectHops: number;
  /** Minimum crawl coverage ratio required to report orphan pages. */
  minCrawlCoverageRatio: number;
}

export const DEFAULT_TECHNICAL_SEO_CONFIG: Readonly<TechnicalSeoConfig> = {
  titleMinLength: 30,
  titleMaxLength: 60,
  metaDescriptionMinLength: 70,
  metaDescriptionMaxLength: 160,
  thinContentWordCount: 200,
  maxCrawlDepth: 4,
  maxRedirectHops: 1,
  minCrawlCoverageRatio: 0.9,
};

export function resolveTechnicalSeoConfig(
  overrides: Partial<TechnicalSeoConfig> = {},
): TechnicalSeoConfig {
  return { ...DEFAULT_TECHNICAL_SEO_CONFIG, ...overrides };
}
