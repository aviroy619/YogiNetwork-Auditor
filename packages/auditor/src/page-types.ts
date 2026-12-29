export type PageType = 'business' | 'article' | 'other';

const strongBusiness = new Set(['contact', 'contact-us', 'get-in-touch', 'about', 'about-us', 'who-we-are', 'location', 'locations', 'our-location', 'our-locations', 'find-us', 'branch', 'branches', 'store', 'stores', 'store-locator', 'office', 'offices', 'service-area', 'service-areas', 'areas-we-serve', 'service', 'services', 'our-services', 'product', 'products', 'pricing', 'prices', 'booking', 'book', 'book-now', 'appointment', 'appointments']);
const weakBusiness = ['contact', 'location', 'branch', 'office', 'service', 'services', 'near', 'clinic', 'showroom'];
const articlePath = /(?:^|\/)(?:blog|news|articles?|posts?|insights|guides|resources|tags?|categories?|authors?)(?:\/|$)|\/(?:20\d{2})(?:\/|$)/i;

export interface PageSignals {
  url: string;
  html?: string | null;
  start?: boolean;
}

function hasArticleJsonLd(html: string): boolean {
  return /"@type"\s*:\s*"(?:Article|BlogPosting|NewsArticle)"/i.test(html);
}

function hasArticleOpenGraph(html: string): boolean {
  return /<(?:meta)\b[^>]*(?:property|name)=["']og:type["'][^>]*content=["']article["']/i.test(html)
    || /<(?:meta)\b[^>]*content=["']article["'][^>]*(?:property|name)=["']og:type["']/i.test(html);
}

export function classifyPage(page: PageSignals): PageType {
  let pathname = '';
  try {
    pathname = new URL(page.url).pathname.replace(/^\/+/, '');
  } catch {
    pathname = page.url.replace(/^https?:\/\//i, '').replace(/^\/+/, '');
  }
  const segments = pathname.split('/').filter(Boolean).map((segment) => segment.replace(/\.(?:html?|php)$/i, '').toLowerCase());
  if (page.start || pathname === '') return 'business';
  if (segments.some((segment) => articlePath.test(`/${segment}/`))) return 'article';
  if (segments.some((segment) => strongBusiness.has(segment))) return 'business';
  if (articlePath.test(`/${pathname}`) || hasArticleJsonLd(page.html ?? '') || hasArticleOpenGraph(page.html ?? '')) return 'article';
  if (segments.some((segment) => weakBusiness.some((word) => segment.split('-').slice(1, -1).includes(word) || segment.startsWith(`${word}-`) || segment.endsWith(`-${word}`)))) return 'business';
  return 'other';
}

export function orderPages<T extends PageSignals>(pages: readonly T[]): T[] {
  const order: Record<PageType, number> = { business: 0, other: 1, article: 2 };
  return [...pages].sort((left, right) => order[classifyPage(left)] - order[classifyPage(right)]);
}
