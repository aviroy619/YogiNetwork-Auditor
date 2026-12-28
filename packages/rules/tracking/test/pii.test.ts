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
