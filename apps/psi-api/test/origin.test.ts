import { describe, expect, it } from 'vitest';
import { decideOrigin } from '../src/origin.js';

describe('origin policy', () => {
  const configured = ' chrome-extension://first , , https://second.example ';
  it('allows the listed origin and echoes it', () => expect(decideOrigin({ configured, requestOrigin: 'chrome-extension://first', requiresOrigin: true })).toEqual({ allowed: true, matchedOrigin: 'chrome-extension://first' }));
  it('allows the second origin', () => expect(decideOrigin({ configured, requestOrigin: 'https://second.example', requiresOrigin: true })).toEqual({ allowed: true, matchedOrigin: 'https://second.example' }));
  it('rejects an unlisted origin', () => expect(decideOrigin({ configured, requestOrigin: 'https://other.example', requiresOrigin: true })).toEqual({ allowed: false }));
  it('allows a missing origin for quota GET', () => expect(decideOrigin({ configured, requestOrigin: undefined, requiresOrigin: false })).toEqual({ allowed: true }));
  it('rejects a missing origin for POST', () => expect(decideOrigin({ configured, requestOrigin: undefined, requiresOrigin: true })).toEqual({ allowed: false }));
});
