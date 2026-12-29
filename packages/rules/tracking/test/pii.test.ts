import { describe, expect, it } from 'vitest';
import { piiInPayloadsRule } from '../src/index.js';
import { findingsFor, pageOnly } from './fixtures.js';

describe('tracking.potential-pii', () => {
  it('redacts emails and phone numbers before reporting', async () => {
    const findings = await findingsFor(piiInPayloadsRule, pageOnly({
      payloadSamples: ['event=lead&email=user@example.com&phone=+1 415 555 0134'],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.metadata?.trackingState).toBe('manual-review');
    expect(findings[0]?.description).toContain('redacted');

    const evidenceText = JSON.stringify(findings[0]?.evidence);
    expect(evidenceText).not.toContain('user@example.com');
    expect(evidenceText).not.toContain('415 555 0134');
    expect(evidenceText).toContain('[redacted-email]');
    expect(evidenceText).toContain('[redacted-number]');
  });

  it('scans request URLs and reports counts without raw values', async () => {
    const findings = await findingsFor(piiInPayloadsRule, pageOnly({
      payloadSamples: [],
      requests: [{
        provider: 'ga4',
        url: 'https://www.google-analytics.com/g/collect?email=buyer%40example.org',
        statusCode: 204,
      }],
    }));
    expect(findings).toHaveLength(1);
    expect(JSON.stringify(findings[0]?.evidence)).not.toContain('buyer@example.org');
  });

  it('reports outgoing payloads as high and names the request source without the query', async () => {
    const findings = await findingsFor(piiInPayloadsRule, pageOnly({
      payloadSamples: [],
      requests: [{ url: 'https://www.google-analytics.com/g/collect?ep.phone=%2B14155550134', statusCode: 204 }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.metadata?.piiSource).toBe('outgoing');
    const evidence = JSON.stringify(findings[0]?.evidence);
    expect(evidence).toContain('Request https://www.google-analytics.com/g/collect');
    expect(evidence).not.toContain('415555');
  });

  it('ignores values in requests to non-tracking hosts', async () => {
    expect(await findingsFor(piiInPayloadsRule, pageOnly({
      payloadSamples: [],
      requests: [{ url: 'https://wa.me/14155550134', statusCode: 200 }],
    }))).toEqual([]);
  });

  it('reports a number only in inline script source as low review, not as sent to tracking', async () => {
    const findings = await findingsFor(piiInPayloadsRule, pageOnly({
      payloadSamples: [],
      requests: [],
      scriptSamples: [{ source: 'script#wa-config (inline script 4)', text: "gtag('config','G-ABC123'); var wa = '+1 415 555 0134';" }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('low');
    expect(findings[0]?.title).toBe('Phone number found in script near tracking code');
    expect(findings[0]?.metadata?.piiSource).toBe('script');
    const evidence = JSON.stringify(findings[0]?.evidence);
    expect(evidence).toContain('script#wa-config');
    expect(evidence).not.toContain('415 555 0134');
  });

  it('passes clean payloads and uncollected payload evidence', async () => {
    expect(await findingsFor(piiInPayloadsRule, pageOnly())).toEqual([]);
    expect(await findingsFor(piiInPayloadsRule, pageOnly({
      payloadSamples: ['event=purchase&value=19.99'],
    }))).toEqual([]);
    expect(await findingsFor(piiInPayloadsRule, pageOnly({
      payloadSamples: undefined,
    }))).toEqual([]);
  });
});
