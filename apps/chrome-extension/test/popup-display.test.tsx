import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AREAS, FindingsCard, ScoreRing, formatGoogleMetric, lighthouseMetricRows, orderFindings, scoreTone, selectStrategyResult } from '../src/popup/popup.js';
import { preparePageSpeedUrl, QUERY_URL_ERROR } from '../src/popup/psi.js';
import { Icon } from '../src/popup/icons.js';

describe('popup display', () => {
  it('uses no substitute score for an unavailable Lighthouse category', () => {
    expect(renderToStaticMarkup(<ScoreRing label="SEO" value={null} />)).toContain('—');
    expect(renderToStaticMarkup(<ScoreRing label="SEO" value={91} />)).toContain('ring good');
  });
  it('colours scores by band', () => {
    expect(scoreTone(90)).toBe('good');
    expect(scoreTone(89)).toBe('average');
    expect(scoreTone(50)).toBe('average');
    expect(scoreTone(49)).toBe('poor');
  });
  it('renders icons as decorative outline SVGs', () => {
    const html = renderToStaticMarkup(<Icon name="store" size={20} />);
    expect(html).toContain('aria-hidden="true"');
    expect(html).toContain('stroke="currentColor"');
    expect(html).toContain('fill="none"');
  });
  it('lists the six audit areas', () => {
    expect(AREAS.map((area) => area.label)).toEqual([
      'Local SEO & business info', 'Technical SEO', 'Structured data', 'Performance', 'Accessibility', 'Analytics & tracking',
    ]);
  });
  it('prepares clean and tracking-only URLs but rejects real query parameters', () => {
    expect(preparePageSpeedUrl('https://example.test/path?utm_source=x#section').url).toBe('https://example.test/path');
    expect(preparePageSpeedUrl('https://example.test/path#section').url).toBe('https://example.test/path');
    expect(preparePageSpeedUrl('https://example.test/path?utm_source=x&gclid=y#section').error).toBeUndefined();
    expect(preparePageSpeedUrl('https://example.test/path?p=12').error).toBe(QUERY_URL_ERROR);
  });
  it('formats Lighthouse metrics and null values', () => {
    expect(formatGoogleMetric(1200)).toBe('1.2 s');
    expect(formatGoogleMetric(340)).toBe('340 ms');
    expect(formatGoogleMetric(0.126, true)).toBe('0.13');
    expect(formatGoogleMetric(null)).toBe('Not available');
    expect(lighthouseMetricRows({ metrics: { ttfbMs: 850 } } as never).find((row) => row[0] === 'Server response')?.[1]).toBe(850);
  });
  it('does not render the findings card without a result', () => {
    expect(renderToStaticMarkup(<FindingsCard result={null} />)).toBe('');
  });
  it('keeps mobile and desktop results separate', () => {
    const mobile = { strategy: 'mobile' } as never;
    const desktop = { strategy: 'desktop' } as never;
    expect(selectStrategyResult({ mobile, desktop }, 'mobile')).toBe(mobile);
    expect(selectStrategyResult({ mobile, desktop }, 'desktop')).toBe(desktop);
  });
  it('orders findings by savings, then lowest score', () => {
    const findings = [
      { id: 'low', title: '', description: '', score: 0.2, displayValue: null, category: [], savingsMs: 0 },
      { id: 'save', title: '', description: '', score: 0.9, displayValue: null, category: [], savingsMs: 500 },
      { id: 'score', title: '', description: '', score: 0.1, displayValue: null, category: [], savingsMs: 0 },
    ] as never;
    expect(orderFindings(findings).map((finding) => finding.id)).toEqual(['save', 'score', 'low']);
  });
});
