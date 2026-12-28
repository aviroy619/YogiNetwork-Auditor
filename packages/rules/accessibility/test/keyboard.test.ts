import { describe, expect, it } from 'vitest';
import type { AccessibilityPage } from '../src/index.js';
import {
  keyboardInaccessibleRule,
  keyboardTrapRule,
  missingFocusIndicatorRule,
  obscuredFocusRule,
} from '../src/index.js';
import { findingsFor, makeData, makePage } from './fixtures.js';

const pageWithKeyboard = (keyboard: AccessibilityPage['keyboard']) =>
  makeData({ pages: [makePage({ keyboard })] });

describe('keyboard navigation rules', () => {
  it('reports interactive elements that are not reachable by keyboard', async () => {
    const findings = await findingsFor(keyboardInaccessibleRule, pageWithKeyboard([
      { kind: 'focus', selector: 'div.card', role: 'button', reachableByTab: false, focusable: false },
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === 'WCAG 2.1.1')).toBe(true);
  });

  it('passes reachable and disabled elements and skips uncollected observations', async () => {
    expect(await findingsFor(keyboardInaccessibleRule, pageWithKeyboard([
      { kind: 'focus', selector: 'button', reachableByTab: true },
      { kind: 'focus', selector: 'div', reachableByTab: false, disabled: true },
      { kind: 'focus', selector: 'div2' },
    ]))).toEqual([]);
    expect(await findingsFor(keyboardInaccessibleRule, pageWithKeyboard(undefined))).toEqual([]);
  });

  it('reports keyboard traps', async () => {
    const findings = await findingsFor(keyboardTrapRule, pageWithKeyboard([
      { kind: 'trap', selector: '#modal', trapped: true },
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('high');
    expect(findings[0]?.evidence.some((item) => item.value === 'WCAG 2.1.2')).toBe(true);
  });

  it('passes non-trapped observations and skips uncollected data', async () => {
    expect(await findingsFor(keyboardTrapRule, pageWithKeyboard([
      { kind: 'trap', selector: '#modal', trapped: false },
    ]))).toEqual([]);
    expect(await findingsFor(keyboardTrapRule, pageWithKeyboard(undefined))).toEqual([]);
  });

  it('reports missing visible focus indicators', async () => {
    const findings = await findingsFor(missingFocusIndicatorRule, pageWithKeyboard([
      { kind: 'focus-indicator', selector: 'a.cta', focusVisible: false },
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === 'WCAG 2.4.7')).toBe(true);
  });

  it('passes visible focus indicators and skips unknown state', async () => {
    expect(await findingsFor(missingFocusIndicatorRule, pageWithKeyboard([
      { kind: 'focus-indicator', selector: 'a.cta', focusVisible: true },
      { kind: 'focus-indicator', selector: 'a.other' },
    ]))).toEqual([]);
  });

  it('reports obscured focused elements', async () => {
    const findings = await findingsFor(obscuredFocusRule, pageWithKeyboard([
      { kind: 'obscured', selector: '#email', obscuredBy: 'sticky-footer' },
    ]));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === 'sticky-footer')).toBe(true);
    expect(findings[0]?.evidence.some((item) => item.value === 'WCAG 2.4.11')).toBe(true);
  });

  it('passes unobscured elements and skips missing observation data', async () => {
    expect(await findingsFor(obscuredFocusRule, pageWithKeyboard([
      { kind: 'obscured', selector: '#email' },
    ]))).toEqual([]);
    expect(await findingsFor(obscuredFocusRule, pageWithKeyboard(undefined))).toEqual([]);
  });
});
