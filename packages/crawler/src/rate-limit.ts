import { sleep } from './url.js';

/** Serializes requests per host and enforces a minimum delay. */
export class HostRateLimiter {
  private baseDelayMs: number;
  private readonly chains = new Map<string, Promise<void>>();
  private readonly penalties = new Map<string, number>();

  constructor(baseDelayMs: number) {
    this.baseDelayMs = baseDelayMs;
  }

  setBaseDelay(ms: number): void {
    this.baseDelayMs = Math.max(this.baseDelayMs, ms);
  }

  setPenalty(host: string, ms: number): void {
    this.penalties.set(host, Math.max(this.penalties.get(host) ?? 0, ms));
  }

  async run<T>(host: string, task: () => Promise<T>, signal?: AbortSignal): Promise<T> {
    const previous = this.chains.get(host) ?? Promise.resolve();
    let release: () => void = () => undefined;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.chains.set(host, previous.then(() => current));
    await previous;
    const delay = Math.max(this.baseDelayMs, this.penalties.get(host) ?? 0);
    this.penalties.delete(host);
    await sleep(delay, signal);
    try {
      return await task();
    } finally {
      release();
      if (this.chains.get(host) === current) {
        // Keep the map small; chain entries are replaced by newer requests.
      }
    }
  }
}

/** Parses Retry-After (seconds or HTTP date), capped by maxDelayMs. */
export function parseRetryAfter(value: string | undefined, maxDelayMs: number): number | undefined {
  if (value === undefined || value.trim() === '') {
    return undefined;
  }
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.min(Math.round(seconds * 1000), maxDelayMs);
  }
  const date = Date.parse(value);
  if (!Number.isNaN(date)) {
    return Math.min(Math.max(0, date - Date.now()), maxDelayMs);
  }
  return undefined;
}
