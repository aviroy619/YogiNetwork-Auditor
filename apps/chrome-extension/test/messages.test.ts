import { describe, expect, it } from 'vitest';
import {
  isAuditResponse,
  isAuditableUrl,
  isRunAuditRequest,
  sanitizeErrorMessage,
} from '../src/shared/messages.js';

describe('isRunAuditRequest', () => {
  it('accepts a run-audit message with a non-negative integer tab id', () => {
    expect(isRunAuditRequest({ type: 'run-audit', tabId: 7 })).toBe(true);
  });

  it('rejects other message types, bad tab ids and non-objects', () => {
    expect(isRunAuditRequest({ type: 'other', tabId: 7 })).toBe(false);
    expect(isRunAuditRequest({ type: 'run-audit', tabId: -1 })).toBe(false);
    expect(isRunAuditRequest({ type: 'run-audit', tabId: 1.5 })).toBe(false);
    expect(isRunAuditRequest({ type: 'run-audit', tabId: '7' })).toBe(false);
    expect(isRunAuditRequest(null)).toBe(false);
    expect(isRunAuditRequest('run-audit')).toBe(false);
  });
});

describe('isAuditResponse', () => {
  it('accepts success and error responses only', () => {
    expect(isAuditResponse({ ok: false, error: 'nope' })).toBe(true);
    expect(isAuditResponse({ ok: false })).toBe(false);
    expect(isAuditResponse({ ok: 'yes' })).toBe(false);
    expect(isAuditResponse(undefined)).toBe(false);
  });
});

describe('isAuditableUrl', () => {
  it('audits only http and https pages', () => {
    expect(isAuditableUrl('https://example.test/contact')).toBe(true);
    expect(isAuditableUrl('http://example.test/')).toBe(true);
    expect(isAuditableUrl('chrome://settings')).toBe(false);
    expect(isAuditableUrl('file:///C:/page.html')).toBe(false);
    expect(isAuditableUrl('not a url')).toBe(false);
  });
});

describe('sanitizeErrorMessage', () => {
  it('strips query strings and fragments from URLs in error text', () => {
    expect(sanitizeErrorMessage(new Error('failed at https://example.test/a?token=abc#x'))).toBe(
      'failed at https://example.test/a',
    );
  });

  it('handles non-Error values and limits the length', () => {
    expect(sanitizeErrorMessage('plain')).toBe('plain');
    expect(sanitizeErrorMessage('x'.repeat(1000)).length).toBe(300);
  });
});
