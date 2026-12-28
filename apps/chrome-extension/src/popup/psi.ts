export type Strategy = 'mobile' | 'desktop';
export type LighthouseCategory = 'performance' | 'accessibility' | 'seo' | 'best-practices';
export interface LighthouseFinding { id: string; title: string; description: string; score: number | null; displayValue: string | null; category: LighthouseCategory[]; savingsMs: number | null; }
export interface LighthouseResult { url: string; strategy: Strategy; fetchedAt: string; scores: Record<LighthouseCategory, number | null>; metrics: Record<string, number | null>; findings: LighthouseFinding[]; fieldInpMs: number | null; cached: boolean; remaining: number; }
const endpoint = 'https://api.yoginetwork.in';

async function installationId(): Promise<string> {
  const stored = await chrome.storage.local.get('installationId');
  if (typeof stored['installationId'] === 'string') return stored['installationId'];
  const id = crypto.randomUUID();
  await chrome.storage.local.set({ installationId: id });
  return id;
}

export async function runPageSpeed(url: string, strategy: Strategy): Promise<LighthouseResult> {
  const response = await fetch(`${endpoint}/v1/psi`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-installation-id': await installationId() }, body: JSON.stringify({ url, strategy }) });
  const payload: unknown = await response.json();
  if (!response.ok) throw new Error(typeof payload === 'object' && payload !== null && 'error' in payload ? String(payload.error) : 'PageSpeed test failed.');
  return payload as LighthouseResult;
}

export async function remainingQuota(): Promise<number> {
  const response = await fetch(`${endpoint}/v1/quota`, { headers: { 'x-installation-id': await installationId() } });
  if (!response.ok) throw new Error('Quota unavailable.');
  const payload = await response.json() as { remaining: number };
  return payload.remaining;
}
