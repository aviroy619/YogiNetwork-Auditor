/** Configurable thresholds for all performance rules. */
export interface PerformanceConfig {
  /** TTFB above this is slow. */
  serverResponseMs: number;
  /** Total transfer weight above this is excessive. */
  totalPageWeightBytes: number;
  javascriptBytes: number;
  cssBytes: number;
  imageBytes: number;
  maxNetworkRequests: number;
  /** Third-party resource duration above this is slow. */
  thirdPartySlowMs: number;
  /** Natural image area / rendered area above this is oversized (retina-aware). */
  imageOversizeAreaRatio: number;
  /** Images rendered smaller than this are ignored (tracking pixels). */
  minImageDisplayPx: number;
  lcpMs: number;
  cls: number;
  tbtMs: number;
  fcpMs: number;
  speedIndexMs: number;
  /** Lighthouse performance score below this is flagged (0..1). */
  lighthouseScore: number;
  /** Field INP above this is poor. */
  inpMs: number;
  /** Minimum interaction samples required before INP is treated as valid. */
  minInpSamples: number;
  /** Redirect overhead (total ms) above this is excessive. */
  redirectOverheadMs: number;
  /** Redirect hops above this are excessive. */
  maxRedirectHops: number;
  /** Static resource max-age below this many days is short (0 = no lifetime). */
  minCacheLifetimeDays: number;
  /** Lighthouse main-thread work above this is excessive. */
  mainThreadWorkMs: number;
  /** Lighthouse long-task count above this is flagged. */
  maxLongTaskCount: number;
  /** Lighthouse DOM node count above this is excessive. */
  domSizeNodes: number;
  /** Minimum wasted bytes before unused JS/CSS is reported. */
  minWastedBytes: number;
}

export const DEFAULT_PERFORMANCE_CONFIG: Readonly<PerformanceConfig> = {
  serverResponseMs: 600,
  totalPageWeightBytes: 2_000_000,
  javascriptBytes: 500_000,
  cssBytes: 100_000,
  imageBytes: 500_000,
  maxNetworkRequests: 100,
  thirdPartySlowMs: 500,
  imageOversizeAreaRatio: 4,
  minImageDisplayPx: 50,
  lcpMs: 2_500,
  cls: 0.1,
  tbtMs: 200,
  fcpMs: 1_800,
  speedIndexMs: 3_400,
  lighthouseScore: 0.9,
  inpMs: 200,
  minInpSamples: 100,
  redirectOverheadMs: 500,
  maxRedirectHops: 1,
  minCacheLifetimeDays: 7,
  mainThreadWorkMs: 4_000,
  maxLongTaskCount: 3,
  domSizeNodes: 800,
  minWastedBytes: 10_240,
};

export function resolvePerformanceConfig(
  overrides: Partial<PerformanceConfig> = {},
): PerformanceConfig {
  return { ...DEFAULT_PERFORMANCE_CONFIG, ...overrides };
}
