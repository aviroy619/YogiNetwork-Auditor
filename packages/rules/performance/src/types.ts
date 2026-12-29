export type MeasurementSource = 'http' | 'browser' | 'lighthouse';

export type DeviceType = 'mobile' | 'desktop' | 'tablet' | 'unknown';

export interface ViewportEvidence {
  width: number;
  height: number;
}

/** Conditions under which the page-level evidence was captured. */
export interface MeasurementContext {
  source: MeasurementSource;
  device?: DeviceType | null;
  viewport?: ViewportEvidence | null;
  /** e.g. "cold-load", "simulated-slow-4g", "no-throttling". */
  conditions?: string | null;
  capturedAt?: string | null;
}

export interface ServerTimingEvidence {
  url: string;
  /** Time to first byte in milliseconds. */
  ttfbMs?: number | null;
  statusCode?: number | null;
}

export interface RedirectHopEvidence {
  url: string;
  statusCode?: number | null;
  durationMs?: number | null;
}

export interface PageRedirectEvidence {
  /** null = collected and no redirects. */
  chain?: readonly RedirectHopEvidence[] | null;
  totalDurationMs?: number | null;
}

export type ResourceType =
  | 'script'
  | 'stylesheet'
  | 'image'
  | 'font'
  | 'document'
  | 'media'
  | 'other';

export interface ResourceEvidence {
  url: string;
  type: ResourceType;
  statusCode?: number | null;
  transferSizeBytes?: number | null;
  decodedSizeBytes?: number | null;
  /** Lowercase content type, e.g. "text/javascript". */
  contentType?: string | null;
  /** Normalised Content-Encoding header ("" or "identity" = none). */
  contentEncoding?: string | null;
  /** Raw Cache-Control header. null = headers were read and the header is absent. */
  cacheControl?: string | null;
  /**
   * True only when the collector actually read this response's headers. Resource Timing data,
   * cross-origin and opaque responses cannot expose headers: those stay false or unset.
   */
  headersRead?: boolean | null;
  thirdParty?: boolean | null;
  durationMs?: number | null;
  /** Image natural size and rendered CSS size. */
  naturalWidth?: number | null;
  naturalHeight?: number | null;
  renderedWidth?: number | null;
  renderedHeight?: number | null;
  /** Whether width/height attributes are present on the element. */
  hasWidthAttribute?: boolean | null;
  hasHeightAttribute?: boolean | null;
  /** Computed CSS font-display value (fonts only). */
  fontDisplay?: string | null;
  /** Render-blocking as reported by the collector. */
  renderBlocking?: boolean | null;
}

/** Lab/browser metrics. Field data lives in {@link FieldMetricsEvidence}. */
export interface PerformanceMetricsEvidence {
  source: MeasurementSource;
  device?: DeviceType | null;
  lcpMs?: number | null;
  cls?: number | null;
  tbtMs?: number | null;
  fcpMs?: number | null;
  speedIndexMs?: number | null;
  /** Main-thread work in ms (browser long-task aggregation or Lighthouse audit). */
  mainThreadWorkMs?: number | null;
  longTaskCount?: number | null;
  longTaskTotalMs?: number | null;
  domNodes?: number | null;
}

/** Real-user field data. Only INP with enough samples is considered valid. */
export interface FieldMetricsEvidence {
  source: 'field';
  device?: DeviceType | null;
  conditions?: string | null;
  capturedAt?: string | null;
  inpP75Ms?: number | null;
  /** Number of interaction samples behind the p75. */
  inpSamples?: number | null;
}

export interface LighthouseAuditItem {
  url?: string | null;
  wastedBytes?: number | null;
  wastedMs?: number | null;
  totalBytes?: number | null;
  transferSize?: number | null;
  duration?: number | null;
  label?: string | null;
  node?: { selector?: string | null; snippet?: string | null } | null;
}

export interface LighthouseAuditEvidence {
  id: string;
  /** 0..1 where 1 passes; null = not scored. */
  score?: number | null;
  numericValue?: number | null;
  displayValue?: string | null;
  details?: { items?: readonly LighthouseAuditItem[] | null } | null;
}

/**
 * Locally executed Lighthouse report. Rules only consume the results;
 * no Lighthouse analysis is recreated or executed here.
 */
export interface LighthouseThrottlingEvidence {
  rttMs?: number | null;
  throughputKbps?: number | null;
  requestLatencyMs?: number | null;
  downloadThroughputKbps?: number | null;
  uploadThroughputKbps?: number | null;
  cpuSlowdownMultiplier?: number | null;
}

export interface LighthouseReportEvidence {
  lighthouseVersion?: string | null;
  formFactor?: 'mobile' | 'desktop' | null;
  throttlingMethod?: 'simulate' | 'devtools' | 'provided' | null;
  /** Throttling values the run was configured with; null = not reported. */
  throttling?: LighthouseThrottlingEvidence | null;
  /** Emulated user agent used for the run. */
  emulatedUserAgent?: string | null;
  fetchTime?: string | null;
  /** Performance category score 0..1. */
  performanceScore?: number | null;
  audits?: Readonly<Record<string, LighthouseAuditEvidence>> | null;
}

/**
 * Performance evidence for one URL.
 *
 * Evidence semantics:
 * - `undefined` -> not collected, rules must not report a confirmed finding.
 * - `null` / empty array -> collected and confirmed absent.
 */
export interface PagePerformanceEvidence {
  url: string;
  context?: MeasurementContext | null;
  server?: ServerTimingEvidence | null;
  redirect?: PageRedirectEvidence | null;
  resources?: readonly ResourceEvidence[] | null;
  metrics?: PerformanceMetricsEvidence | null;
  field?: FieldMetricsEvidence | null;
  lighthouse?: LighthouseReportEvidence | null;
}

/** Domain data passed to the rules through `context.data.performance`. */
export interface PerformanceData {
  pages: readonly PagePerformanceEvidence[];
}
