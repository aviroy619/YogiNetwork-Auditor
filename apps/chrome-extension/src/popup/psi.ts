export type Strategy = 'mobile' | 'desktop';
export type LighthouseCategory = 'performance' | 'accessibility' | 'seo' | 'best-practices';
export interface LighthouseFinding { id: string; title: string; description: string; score: number | null; displayValue: string | null; category: LighthouseCategory[]; savingsMs: number | null; }
export interface LighthouseResult { url: string; strategy: Strategy; fetchedAt: string; scores: Record<LighthouseCategory, number | null>; metrics: Record<string, number | null>; findings: LighthouseFinding[]; fieldInpMs: number | null; cached: boolean; remaining: number; }
const endpoint = 'https://api.yoginetwork.in';
const TRACKING = /^(utm_.+|gclid|gbraid|wbraid|fbclid|msclkid|_ga|_gl|mc_cid|mc_eid)$/i;
export const QUERY_URL_ERROR = "PageSpeed can't test URLs with query parameters. Open the page without them and try again.";
export const PAGE_SPEED_UNAVAILABLE = 'PageSpeed service is unavailable. Your local audit is not affected.';

export function preparePageSpeedUrl(input: string): { url: string; error?: string } {
  const parsed = new URL(input);
  parsed.hash = '';
  for (const key of [...parsed.searchParams.keys()]) if (TRACKING.test(key)) parsed.searchParams.delete(key);
  if ([...parsed.searchParams.keys()].length > 0) return { url: parsed.toString(), error: QUERY_URL_ERROR };
  return { url: parsed.toString() };
}

async function installationId(): Promise<string> {
  const stored = await chrome.storage.local.get('installationId');
  if (typeof stored['installationId'] === 'string') return stored['installationId'];
  const id = crypto.randomUUID();
  await chrome.storage.local.set({ installationId: id });
  return id;
}

export async function runPageSpeed(url: string, strategy: Strategy): Promise<LighthouseResult> {
  const prepared = preparePageSpeedUrl(url);
  if (prepared.error) throw new Error(prepared.error);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 145000);
  let response: Response;
  try {
    response = await fetch(`${endpoint}/v1/psi`, { method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json', 'x-installation-id': await installationId() }, body: JSON.stringify({ url: prepared.url, strategy }) });
  } catch (error) { throw new Error(error instanceof DOMException && error.name === 'AbortError' ? 'PageSpeed timed out. Try again.' : PAGE_SPEED_UNAVAILABLE); }
  finally { clearTimeout(timer); }
  let payload: unknown;
  try { payload = await response.json(); } catch { throw new Error(PAGE_SPEED_UNAVAILABLE); }
  if (!response.ok) throw new Error(typeof payload === 'object' && payload !== null && 'error' in payload ? String(payload.error) : 'PageSpeed test failed.');
  return payload as LighthouseResult;
}

export async function remainingQuota(): Promise<number> {
  const response = await fetch(`${endpoint}/v1/quota`, { headers: { 'x-installation-id': await installationId() } });
  if (!response.ok) throw new Error('Quota unavailable.');
  const payload = await response.json() as { remaining: number };
  return payload.remaining;
}
