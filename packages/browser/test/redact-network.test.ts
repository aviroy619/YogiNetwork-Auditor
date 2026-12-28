import { describe, expect, it } from 'vitest';
import { BrowserNetworkRecorder, isLocalResourceUrl, providerFromUrl, redactNetworkUrl, sanitizeError, sanitizeHeaders } from '../src/index.js';

describe('network redaction', () => {
  it('removes credentials, fragments and sensitive query values but keeps harmless parameters', () => {
    const value = redactNetworkUrl('https://user:pw@cdn.example.test/app.js?token=secret&v=1&email=a@b.c#frag');
    expect(value).not.toContain('pw@');
    expect(value).not.toContain('secret');
    expect(value).not.toContain('a@b.c');
    expect(value).not.toContain('#frag');
    expect(value).toContain('v=1');
    expect(value).toContain('redacted');
  });

  it('truncates very long URLs', () => {
    const long = `https://example.test/x?v=${'a'.repeat(1000)}`;
    expect(redactNetworkUrl(long).length).toBeLessThanOrEqual(501);
  });

  it('drops cookies and authorization headers and normalizes header names', () => {
    const headers = sanitizeHeaders({
      'Content-Type': 'text/html',
      'Set-Cookie': 'session=abc',
      Authorization: 'Bearer xyz',
      'X-Api-Key': 'key',
    });
    expect(headers).toEqual({ 'content-type': 'text/html' });
  });

  it('strips URLs embedded in error messages', () => {
    const message = sanitizeError(new Error('failed at https://example.test/a?access_token=zzz'));
    expect(message).not.toContain('zzz');
  });
});

describe('BrowserNetworkRecorder', () => {
  it('records each request once, attributes providers and never counts blocked requests as failures', () => {
    const recorder = new BrowserNetworkRecorder('https://example.test/', 10);
    recorder.onRequest({ url: 'https://www.google-analytics.com/g/collect?v=2', method: 'POST', resourceType: 'beacon' });
    recorder.onRequest({ url: 'https://www.google-analytics.com/g/collect?v=2', method: 'POST', resourceType: 'beacon' });
    recorder.onBlocked('http://10.0.0.5/pixel.gif', 'GET');
    recorder.onFailure('http://10.0.0.5/pixel.gif', 'GET');
    recorder.onResponse('https://www.google-analytics.com/g/collect?v=2', 'POST', 204);

    const snapshot = recorder.snapshot('2026-01-01T00:00:00.000Z');
    expect(snapshot.observations).toHaveLength(1);
    expect(snapshot.observations[0]).toMatchObject({ provider: 'ga4', statusCode: 204, thirdParty: true, method: 'POST' });
    expect(snapshot.blockedCount).toBe(1);
    expect(snapshot.failedCount).toBe(0);
    expect(snapshot.requestsTruncated).toBe(false);
  });

  it('marks failures and truncation explicitly', () => {
    const recorder = new BrowserNetworkRecorder('https://example.test/', 1);
    recorder.onRequest({ url: 'https://cdn.example.test/a.js', method: 'GET', resourceType: 'script' });
    recorder.onRequest({ url: 'https://cdn.example.test/b.js', method: 'GET', resourceType: 'script' });
    recorder.onFailure('https://cdn.example.test/a.js', 'GET');

    const snapshot = recorder.snapshot('2026-01-01T00:00:00.000Z');
    expect(snapshot.observations).toHaveLength(1);
    expect(snapshot.failedCount).toBe(1);
    expect(snapshot.requestsTruncated).toBe(true);
  });
});

describe('provider attribution and local URLs', () => {
  it('attributes known tracking hosts from the URL only', () => {
    expect(providerFromUrl('https://www.googletagmanager.com/gtm.js?id=GTM-X')).toBe('gtm');
    expect(providerFromUrl('https://connect.facebook.net/en_US/fbevents.js')).toBe('meta-pixel');
    expect(providerFromUrl('https://example.test/app.js')).toBeNull();
  });

  it('treats data: and blob: URLs as local resources', () => {
    expect(isLocalResourceUrl('data:image/gif;base64,AAAA')).toBe(true);
    expect(isLocalResourceUrl('https://example.test/')).toBe(false);
  });
});
