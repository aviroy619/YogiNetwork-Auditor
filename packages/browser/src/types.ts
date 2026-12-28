import type { BrowserDomEvidence, BrowserViewportName } from '@yoginetwork/browser-dom';
import type { CollectorAuditData, HtmlCollectorOptions, HtmlPageEvidence } from '@yoginetwork/collector-html';
import type {
  ConversionPage,
  ConversionPageType,
  FormEvidence,
  LinkEvidence,
  ViewportEvidence,
} from '@yoginetwork/rules-conversion';
import type { LocalSeoPage } from '@yoginetwork/rules-local-seo';
import type { PagePerformanceEvidence, PerformanceMetricsEvidence } from '@yoginetwork/rules-performance';
import type { SchemaPage } from '@yoginetwork/rules-schema';
import type { TechnicalSeoPage } from '@yoginetwork/rules-technical-seo';
import type { NetworkObservation, PageTrackingEvidence } from '@yoginetwork/rules-tracking';
import type { AxeCollectionResult } from '@yoginetwork/axe';
import type { LighthouseOutcome, LighthouseThrottlingMethod } from '@yoginetwork/lighthouse';

export interface BrowserAuditTarget {
  url: string;
  /** Optional label used by callers; never sent to the page. */
  label?: string | null;
}

export interface BrowserAuditViewport {
  name: BrowserViewportName;
  width: number;
  height: number;
  deviceScaleFactor: number;
  isMobile: boolean;
}

export interface BrowserAuditOptions {
  /** Explicitly selected URLs only; the browser collector never crawls the site. */
  targets: readonly BrowserAuditTarget[];
  viewports?: readonly BrowserAuditViewport[];
  /** Hard cap on rendered pages (default 5). */
  maxPages?: number;
  /** Browser contexts opened in parallel (default 1). */
  concurrency?: number;
  navigationTimeoutMs?: number;
  /** Extra wait for JavaScript-rendered content after load (default 500ms). */
  settleMs?: number;
  waitUntil?: 'load' | 'domcontentloaded' | 'networkidle';
  signal?: AbortSignal;
  allowPrivateAddresses?: boolean;
  /** Block private destinations, non-HTTP requests and downloads (default true). */
  blockUnsafeRequests?: boolean;
  headless?: boolean;
  userAgent?: string;
  serviceWorkers?: 'allow' | 'block';
  maxNetworkEvents?: number;
  maxRenderedHtmlChars?: number;
  chromiumExecutablePath?: string;
  htmlCollectorOptions?: HtmlCollectorOptions;
  /**
   * Optional axe-core checks on each rendered viewport. Off by default; needs the
   * `runAxe` dependency to be supplied by the caller (see BrowserAuditDependencies).
   */
  axe?: {
    enabled: boolean;
    tags?: readonly string[];
    includeHtml?: boolean;
    timeoutMs?: number;
  };
  /**
   * Optional Lab-only Lighthouse runs on the selected pages. Off by default; needs the
   * `lighthouse` dependency. Runs are serialised by the collector.
   */
  lighthouse?: {
    enabled: boolean;
    formFactors?: readonly ('mobile' | 'desktop')[];
    timeoutMs?: number;
    throttlingMethod?: LighthouseThrottlingMethod;
  };
  /** Called after each page for progress reporting/cancellation checks. */
  onPage?: (page: BrowserAuditPage) => void;
}

export interface BrowserEvidenceProvenance {
  source: 'playwright-chromium';
  url: string;
  finalUrl: string;
  viewport: BrowserViewportName;
  capturedAt: string;
  renderedHtml: boolean;
  networkObserved: boolean;
  /** Evidence layers kept separate so rules and reports can label each claim's origin. */
  layers: {
    /** Static HTML rules run over the rendered DOM (HTML collector). */
    staticHtml: 'rendered-html';
    /** Values read from the live DOM (rendered content, attributes, text). */
    rendered: true;
    /** Geometry, computed style and timing measured in the browser. */
    measured: true;
    /** Passive request/response observations only; no synthetic events were generated. */
    passiveNetwork: true;
  };
}

export interface BrowserResponseEvidence {
  statusCode: number | null;
  statusText: string;
  url: string;
  headers: Readonly<Record<string, string>>;
  contentType: string | null;
  redirectChain: readonly { url: string; statusCode: number | null }[];
}

export interface BrowserNetworkEvidence {
  observations: readonly NetworkObservation[];
  failedCount: number;
  blockedCount: number;
  requestsTruncated: boolean;
  capturedAt: string;
}

export interface BrowserViewportSnapshot {
  viewport: BrowserAuditViewport;
  dom: BrowserDomEvidence;
  network: BrowserNetworkEvidence;
  response: BrowserResponseEvidence | null;
  /** axe-core result for this viewport; undefined = axe not enabled for this run. */
  axe?: AxeCollectionResult;
  /** Rule-ready static/HTML evidence computed from this viewport's rendered HTML. */
  htmlEvidence: HtmlPageEvidence;
  /** Page-level rule evidence with browser measurements merged in. */
  audit: BrowserPageAudit;
}

export interface BrowserPageAudit {
  technicalSeo: TechnicalSeoPage;
  localSeo: LocalSeoPage;
  conversion: ConversionPage;
  schema: SchemaPage;
  tracking: PageTrackingEvidence;
  performance: PagePerformanceEvidence;
}

export interface BrowserAuditPage {
  url: string;
  finalUrl: string;
  status: 'audited' | 'blocked' | 'failed' | 'cancelled';
  error?: string;
  provenance: BrowserEvidenceProvenance | null;
  viewports: readonly BrowserViewportSnapshot[];
  /** Lab-only Lighthouse outcomes, one per requested form factor; undefined = not enabled. */
  lighthouse?: readonly LighthouseOutcome[];
  /** Primary viewport audit (first configured viewport, desktop by default). */
  audit: BrowserPageAudit | null;
  limitations: readonly string[];
  startedAt: string;
  finishedAt: string;
}

export interface BrowserAuditSiteEvidence {
  /** Browser audits cover selected pages only; site-wide conclusions are not asserted. */
  crawlCoverage: { sufficient: false; pagesAudited: number; pagesDiscovered: null };
  robotsTxt: null;
  sitemap: null;
}

export interface BrowserAuditData extends CollectorAuditData {
  technicalSeo: CollectorAuditData['technicalSeo'] & { site: BrowserAuditSiteEvidence };
}

export interface BrowserAuditUnverifiedCheck {
  id: string;
  description: string;
  reason: string;
}

export interface BrowserAuditResult {
  target: { url: string };
  status: 'completed' | 'partial' | 'cancelled' | 'failed';
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  pages: readonly BrowserAuditPage[];
  auditData: BrowserAuditData | null;
  unverified: readonly BrowserAuditUnverifiedCheck[];
  limitations: readonly string[];
}

export type { BrowserDomEvidence, ConversionPageType, FormEvidence, LinkEvidence, ViewportEvidence, PerformanceMetricsEvidence };
