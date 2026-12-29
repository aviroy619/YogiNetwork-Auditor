import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AREAS, ScoreRing, scoreTone } from '../src/popup/popup.js';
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
});
