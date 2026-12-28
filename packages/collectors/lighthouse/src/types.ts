import type { LighthouseReportEvidence, PerformanceMetricsEvidence } from '@yoginetwork/rules-performance';

export type LighthouseFormFactor = 'mobile' | 'desktop';
export type LighthouseThrottlingMethod = 'simulate' | 'devtools';

/** Raw Lighthouse result (`lhr`). Typed as unknown and validated during normalization. */
export type RawLhr = Readonly<Record<string, unknown>>;

export interface LighthouseRunRequest {
  url: string;
  formFactor: LighthouseFormFactor;
  /** Remote debugging port of the Chromium that Lighthouse should attach to. */
  port: number;
  timeoutMs: number;
  throttlingMethod: LighthouseThrottlingMethod;
}

/** Executes one Lighthouse run. Injected so tests never launch Lighthouse. */
export type LighthouseRunner = (request: LighthouseRunRequest) => Promise<RawLhr>;

export interface LighthouseBrowserHandle {
  close(): Promise<void>;
}

/** Launches a Chromium that exposes a remote debugging port. Reuse of an existing install is the caller's choice. */
export type LighthouseBrowserLauncher = (options: { port: number }) => Promise<LighthouseBrowserHandle>;

export interface LighthouseRunInput {
  url: string;
  formFactor: LighthouseFormFactor;
  timeoutMs?: number;
  throttlingMethod?: LighthouseThrottlingMethod;
  signal?: AbortSignal;
}

export type LighthouseOutcomeStatus = 'completed' | 'failed' | 'blocked' | 'cancelled';

/**
 * Result of one Lighthouse run. Always lab data: Lighthouse never produces field
 * (real-user) metrics, so `labOnly` is fixed to true and field evidence stays unset.
 */
export interface LighthouseOutcome {
  url: string;
  formFactor: LighthouseFormFactor;
  status: LighthouseOutcomeStatus;
  error?: string;
  report: LighthouseReportEvidence | null;
  metrics: PerformanceMetricsEvidence | null;
  labOnly: true;
}

export interface LighthouseCollectorConfig {
  launchBrowser: LighthouseBrowserLauncher;
  /** Defaults to the locally installed Lighthouse. */
  runner?: LighthouseRunner;
  /** Chooses a free local port. Defaults to an OS-assigned port. */
  getFreePort?: () => Promise<number>;
  /** Default 120000 ms. */
  defaultTimeoutMs?: number;
  /** Default "simulate", Lighthouse's default throttling model. */
  defaultThrottlingMethod?: LighthouseThrottlingMethod;
  /**
   * Lighthouse loads subresources through its own Chromium tab, outside the browser
   * adapter's request guard. Runs are refused unless this is explicitly true.
   */
  acceptUngatedSubresources?: boolean;
}

export interface LighthouseCollector {
  /** Runs queue: at most one Lighthouse audit is in progress at a time. */
  run(input: LighthouseRunInput): Promise<LighthouseOutcome>;
}
