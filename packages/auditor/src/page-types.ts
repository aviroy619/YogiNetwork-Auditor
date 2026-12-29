export type PageType = 'business' | 'article' | 'other';

const businessPath = /^(?:contact|about|location|branch|store|office|service-area|services|products|pricing|booking)(?:\/|$)/i;
const articlePath = /(?:^|\/)(?:blog|news|articles?|posts?|insights|guides|resources|tags?|categories?|authors?)(?:\/|$)|\/(?:20\d{2})(?:\/|$)/i;

export interface PageSignals {
  url: string;
  html?: string | null;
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
  if (pathname === '') return 'business';
  if (businessPath.test(pathname)) return 'business';
  if (articlePath.test(pathname) || hasArticleJsonLd(page.html ?? '') || hasArticleOpenGraph(page.html ?? '')) return 'article';
  return 'other';
}

export function orderPages<T extends PageSignals>(pages: readonly T[]): T[] {
  const order: Record<PageType, number> = { business: 0, other: 1, article: 2 };
  return [...pages].sort((left, right) => order[classifyPage(left)] - order[classifyPage(right)]);
}
