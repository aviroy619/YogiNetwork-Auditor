import { describe, expect, it } from 'vitest';
import {
  horizontalOverflowRule,
  overlappingInteractiveElementsRule,
  smallTouchTargetsRule,
  type ConversionPage,
} from '../src/index.js';
import { findingsFor, makeData, makeInteractive, makePage } from './fixtures.js';

const withPage = (overrides: Partial<ConversionPage>) => makeData({ pages: [makePage(overrides)] });

const mobileViewport = (overrides = {}) => ({
  name: 'mobile' as const,
  width: 390,
  height: 844,
  ...overrides,
});

describe('conversion.horizontal-overflow', () => {
  it('reports measured horizontal overflow', async () => {
    const findings = await findingsFor(horizontalOverflowRule, withPage({
      viewports: [mobileViewport({ horizontalOverflowPx: 40 })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('passes pages within tolerance', async () => {
    expect(await findingsFor(horizontalOverflowRule, withPage({
      viewports: [mobileViewport({ horizontalOverflowPx: 1 })],
    }))).toEqual([]);
  });

  it('does not report when overflow was not measured', async () => {
    expect(await findingsFor(horizontalOverflowRule, withPage({ viewports: [mobileViewport()] }))).toEqual([]);
    expect(await findingsFor(horizontalOverflowRule, withPage({ viewports: undefined }))).toEqual([]);
  });
});

describe('conversion.small-touch-targets', () => {
  it('reports mobile targets below the minimum size', async () => {
    const findings = await findingsFor(smallTouchTargetsRule, withPage({
      viewports: [mobileViewport({
        interactiveElements: [makeInteractive({ rect: { x: 0, y: 0, width: 16, height: 16 } })],
      })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('medium');
    expect(findings[0]?.confidence).toBe('high');
  });

  it('passes large targets, hidden targets and unmeasured elements', async () => {
    expect(await findingsFor(smallTouchTargetsRule, withPage({}))).toEqual([]);
    expect(await findingsFor(smallTouchTargetsRule, withPage({
      viewports: [mobileViewport({
        interactiveElements: [
          makeInteractive({ visible: false, rect: { x: 0, y: 0, width: 12, height: 12 } }),
          makeInteractive({ rect: null }),
        ],
      })],
    }))).toEqual([]);
  });

  it('does not report without a mobile viewport', async () => {
    expect(await findingsFor(smallTouchTargetsRule, withPage({ viewports: [] }))).toEqual([]);
  });
});

describe('conversion.overlapping-interactive-elements', () => {
  it('warns when interactive elements overlap on mobile', async () => {
    const rect = { x: 16, y: 260, width: 120, height: 48 };
    const findings = await findingsFor(overlappingInteractiveElementsRule, withPage({
      viewports: [mobileViewport({
        interactiveElements: [
          makeInteractive({ text: 'Call', rect }),
          makeInteractive({ text: 'Chat', rect: { x: 20, y: 265, width: 120, height: 48 } }),
        ],
      })],
    }));

    expect(findings).toHaveLength(1);
    expect(findings[0]?.severity).toBe('low');
    expect(findings[0]?.confidence).toBe('medium');
  });

  it('passes separated elements', async () => {
    expect(await findingsFor(overlappingInteractiveElementsRule, withPage({
      viewports: [mobileViewport({
        interactiveElements: [
          makeInteractive({ rect: { x: 16, y: 100, width: 120, height: 48 } }),
          makeInteractive({ rect: { x: 16, y: 400, width: 120, height: 48 } }),
        ],
      })],
    }))).toEqual([]);
  });

  it('does not report without collected elements', async () => {
    expect(await findingsFor(overlappingInteractiveElementsRule, withPage({ viewports: [] }))).toEqual([]);
  });
});
