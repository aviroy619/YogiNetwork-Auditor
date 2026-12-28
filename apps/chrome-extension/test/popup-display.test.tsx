import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Discovery, Score } from '../src/popup/popup.js';

describe('popup evidence display', () => {
  it('shows schema formats, types and expandable properties', () => {
    const html = renderToStaticMarkup(<Discovery view="structured-data" data={{ business: { names: [], addresses: [], phones: [], emails: [], hours: [], maps: [], social: [] }, schema: { types: ['LocalBusiness'], entities: [{ types: ['LocalBusiness'], format: 'json-ld', properties: { name: 'Example' } }], syntaxErrors: [], jsonLdParseErrors: 1, microdataScopes: 2, rdfaScopes: 3 } }} />);
    expect(html).toContain('LocalBusiness');
    expect(html).toContain('JSON-LD syntax errors:');
    expect(html).toContain('Microdata scopes: 2');
    expect(html).toContain('RDFa scopes: 3');
    expect(html).toContain('Example');
  });
  it('uses no substitute score for an unavailable Lighthouse category', () => {
    expect(renderToStaticMarkup(<Score label="SEO" value={null} />)).toContain('—');
    expect(renderToStaticMarkup(<Score label="SEO" value={91} />)).toContain('good');
  });
});
