import { describe, expect, it } from 'vitest';
import {
  popupObstructingContentRule,
  stickyElementObstructingContentRule,
  type ConversionPage,
} from '../src/index.js';
import { findingsFor, makeData, makePage } from './fixtures.js';

const withPage = (overrides: Partial<ConversionPage>) => makeData({ pages: [makePage(overrides)] });

describe('conversion.popup-obstructing-content', () => {
  it('reports a measured popup covering the primary content', async () => {
    const findings = await findingsFor(popupObstructingContentRule, withPage({
      popups: [{ kind: 'cookie', viewport: 'mobile', visible: true, coversPrimaryContent: true, dismissible: false }],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
    expect(findings[0]?.evidence.some((item) => item.value === 'no')).toBe(true);
  });

  it('passes unobstructing or hidden popups', async () => {
    expect(await findingsFor(popupObstructingContentRule, withPage({
      popups: [{ visible: true, coversPrimaryContent: false }],
    }))).toEqual([]);
    expect(await findingsFor(popupObstructingContentRule, withPage({
      popups: [{ visible: false, coversPrimaryContent: true }],
    }))).toEqual([]);
  });

  it('does not report when obstruction was not measured', async () => {
    expect(await findingsFor(popupObstructingContentRule, withPage({
      popups: [{ visible: true, coversPrimaryContent: null }],
    }))).toEqual([]);
    expect(await findingsFor(popupObstructingContentRule, withPage({ popups: undefined }))).toEqual([]);
  });
});

describe('conversion.sticky-element-obstructing-content', () => {
  it('reports sticky elements covering content or controls', async () => {
    const content = await findingsFor(stickyElementObstructingContentRule, withPage({
      stickyElements: [{ kind: 'header', viewport: 'mobile', coversContent: true, heightPx: 240 }],
    }));
    expect(content).toHaveLength(1);
    expect(content[0]?.severity).toBe('medium');

    const controls = await findingsFor(stickyElementObstructingContentRule, withPage({
      stickyElements: [{ kind: 'footer', coversControls: true }],
    }));
    expect(controls).toHaveLength(1);
  });

  it('passes harmless sticky elements', async () => {
    expect(await findingsFor(stickyElementObstructingContentRule, withPage({
      stickyElements: [{ kind: 'header', coversContent: false, coversControls: false }],
    }))).toEqual([]);
  });

  it('does not report unmeasured sticky element states', async () => {
    expect(await findingsFor(stickyElementObstructingContentRule, withPage({
      stickyElements: [{ kind: 'header' }],
    }))).toEqual([]);
    expect(await findingsFor(stickyElementObstructingContentRule, withPage({ stickyElements: undefined }))).toEqual([]);
  });
});
