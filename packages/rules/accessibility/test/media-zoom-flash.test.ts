import { describe, expect, it } from 'vitest';
import type { AccessibilityPage } from '../src/index.js';
import {
  autoplayAudioRule,
  flashingContentRule,
  missingCaptionsRule,
  zoomReflowRule,
} from '../src/index.js';
import { findingsFor, makeData, makePage } from './fixtures.js';

const pageWith = (overrides: Partial<AccessibilityPage>) =>
  makeData({ pages: [makePage(overrides)] });

describe('media captions', () => {
  it('reports missing captions when applicable', async () => {
    const findings = await findingsFor(missingCaptionsRule, pageWith({
      media: [{ kind: 'video', hasCaptions: false, applicableCaptions: true }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === 'WCAG 1.2.2')).toBe(true);
  });

  it('keeps unknown caption applicability as manual review', async () => {
    const findings = await findingsFor(missingCaptionsRule, pageWith({
      media: [{ kind: 'video', hasCaptions: false, applicableCaptions: undefined }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.metadata?.accessibilityState).toBe('manual-review');
  });

  it('passes captioned media, non-applicable media and uncollected data', async () => {
    expect(await findingsFor(missingCaptionsRule, pageWith({
      media: [
        { kind: 'video', hasCaptions: true, applicableCaptions: true },
        { kind: 'video', hasCaptions: false, applicableCaptions: false },
        { kind: 'audio', hasCaptions: undefined },
      ],
    }))).toEqual([]);
    expect(await findingsFor(missingCaptionsRule, pageWith({ media: undefined }))).toEqual([]);
  });
});

describe('autoplay audio', () => {
  it('reports autoplaying audio without controls', async () => {
    const findings = await findingsFor(autoplayAudioRule, pageWith({
      media: [{ kind: 'audio', autoplay: true, hasControls: false }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.evidence.some((item) => item.value === 'WCAG 1.4.2')).toBe(true);
  });

  it('keeps uncontrolled state unknown as manual review', async () => {
    const findings = await findingsFor(autoplayAudioRule, pageWith({
      media: [{ kind: 'audio', autoplay: true }],
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.accessibilityState).toBe('manual-review');
  });

  it('passes muted audio, audio with controls, video and uncollected media', async () => {
    expect(await findingsFor(autoplayAudioRule, pageWith({
      media: [
        { kind: 'audio', autoplay: true, hasControls: false, muted: true },
        { kind: 'audio', autoplay: true, hasControls: true },
        { kind: 'video', autoplay: true, hasControls: false },
        { kind: 'audio', autoplay: false, hasControls: false },
      ],
    }))).toEqual([]);
    expect(await findingsFor(autoplayAudioRule, pageWith({ media: undefined }))).toEqual([]);
  });
});

describe('zoom reflow', () => {
  it('reports content inaccessible at increased zoom', async () => {
    const findings = await findingsFor(zoomReflowRule, pageWith({
      zoom: { zoomPercent: 200, contentClipped: true, horizontalScroll: true },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('confirmed');
    expect(findings[0]?.evidence.some((item) => item.value === 'WCAG 1.4.10')).toBe(true);
  });

  it('marks unmeasured obstruction signals as unverified', async () => {
    const findings = await findingsFor(zoomReflowRule, pageWith({ zoom: { zoomPercent: 200 } }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.metadata?.accessibilityState).toBe('unverified');
  });

  it('passes reflowing content and skips low zoom or uncollected evidence', async () => {
    expect(await findingsFor(zoomReflowRule, pageWith({
      zoom: { zoomPercent: 200, contentClipped: false, contentOverlap: false, horizontalScroll: false },
    }))).toEqual([]);
    expect(await findingsFor(zoomReflowRule, pageWith({
      zoom: { zoomPercent: 100, contentClipped: true },
    }))).toEqual([]);
    expect(await findingsFor(zoomReflowRule, pageWith({ zoom: undefined }))).toEqual([]);
  });
});

describe('flashing content', () => {
  it('flags fast flashing for manual review only', async () => {
    const findings = await findingsFor(flashingContentRule, pageWith({
      flashing: { flashesPerSecond: 5, areaPercent: 30, selector: '#banner' },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.classification).toBe('heuristic');
    expect(findings[0]?.metadata?.accessibilityState).toBe('manual-review');
    expect(findings[0]?.evidence.some((item) => item.value === 'WCAG 2.3.1')).toBe(true);
    expect(findings[0]?.description).toContain('cannot confirm');
  });

  it('honours explicit manual-review flags', async () => {
    const findings = await findingsFor(flashingContentRule, pageWith({
      flashing: { requiresManualReview: true },
    }));
    expect(findings).toHaveLength(1);
    expect(findings[0]?.metadata?.accessibilityState).toBe('manual-review');
  });

  it('passes slow flashing and skips uncollected evidence', async () => {
    expect(await findingsFor(flashingContentRule, pageWith({
      flashing: { flashesPerSecond: 1 },
    }))).toEqual([]);
    expect(await findingsFor(flashingContentRule, pageWith({ flashing: undefined }))).toEqual([]);
  });
});
