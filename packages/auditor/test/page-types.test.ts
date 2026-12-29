import { describe, expect, it } from 'vitest';
import { classifyPage, orderPages } from '../src/page-types.js';

describe('page types', () => {
  it('classifies business, article, and other paths', () => {
    expect(classifyPage({ url: 'https://example.test/' })).toBe('business');
    expect(classifyPage({ url: 'https://example.test/contact' })).toBe('business');
    expect(classifyPage({ url: 'https://example.test/blog/post' })).toBe('article');
    expect(classifyPage({ url: 'https://example.test/privacy' })).toBe('other');
  });

  it('lets business paths win and detects article JSON-LD at a root URL', () => {
    expect(classifyPage({ url: 'https://example.test/contact', html: '<script type="application/ld+json">{"@type":"BlogPosting"}</script>' })).toBe('business');
    expect(classifyPage({ url: 'https://example.test/story', html: '<script type="application/ld+json">{"@type":"BlogPosting"}</script>' })).toBe('article');
  });

  it('orders business pages before other and article pages', () => {
    const pages = [{ url: 'https://example.test/blog/post' }, { url: 'https://example.test/' }, { url: 'https://example.test/privacy' }];
    expect(orderPages(pages).map((page) => page.url)).toEqual(['https://example.test/', 'https://example.test/privacy', 'https://example.test/blog/post']);
  });
});
