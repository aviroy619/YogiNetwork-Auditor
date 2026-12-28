/**
 * Audit modules defined in BLUEPRINT.md.
 * Every rule and finding belongs to exactly one category.
 */
export type AuditCategory =
  | 'local-seo'
  | 'conversion'
  | 'technical-seo'
  | 'structured-data'
  | 'performance'
  | 'accessibility'
  | 'analytics';

export const AUDIT_CATEGORIES = [
  'local-seo',
  'conversion',
  'technical-seo',
  'structured-data',
  'performance',
  'accessibility',
  'analytics',
] as const satisfies readonly AuditCategory[];

export const AUDIT_CATEGORY_LABELS: Readonly<Record<AuditCategory, string>> = {
  'local-seo': 'Local SEO and Business Information',
  'conversion': 'Conversion and Usability',
  'technical-seo': 'Technical SEO',
  'structured-data': 'Structured Data',
  'performance': 'Performance',
  'accessibility': 'Accessibility',
  'analytics': 'Analytics and Tracking',
};

export function isAuditCategory(value: unknown): value is AuditCategory {
  return typeof value === 'string' && (AUDIT_CATEGORIES as readonly string[]).includes(value);
}
