import { afterEach, describe, expect, it, vi } from 'vitest';
import { explainAuditError, requestPageAddressConsent } from '../src/shared/browser.js';

afterEach(() => vi.unstubAllGlobals());

describe('browser differences', () => {
  it('asks for consent in Firefox only', async () => {
    const request = vi.fn(async () => false);
    vi.stubGlobal('chrome', { permissions: { request } });
    expect(await requestPageAddressConsent(false)).toBe(true);
    expect(request).not.toHaveBeenCalled();
    expect(await requestPageAddressConsent(true)).toBe(false);
    expect(request).toHaveBeenCalledWith({ data_collection: ['browsingActivity'] });
  });
  it('explains a page Firefox protects', () => {
    expect(explainAuditError('Missing host permission for the tab')).toContain('does not let extensions read this page');
    expect(explainAuditError('Other')).toBe('Other');
  });
});
