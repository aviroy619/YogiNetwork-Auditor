# Yogi Network Auditor

Free, read-only website audits for local businesses, developers and SEO teams. Built by [Yogi Network](https://yoginetwork.in).

It finds problems in local SEO, technical SEO, structured data, performance, accessibility, tracking and conversion. It reports what it found, shows the evidence and suggests a fix. It never changes your website.

## Quick start

You need Node.js 20 or later.

```sh
npx @yoginetwork/auditor https://example.com
```

This crawls up to 25 pages and prints a report. Contact, about, location and service pages are read first. Blog posts are read last and are left out of the local business checks.

## Common uses

```sh
# Local business checks across the whole site
npx @yoginetwork/auditor https://example.com --category local-seo

# One page only
npx @yoginetwork/auditor https://example.com/services --page

# Save a report to share
npx @yoginetwork/auditor https://example.com --format md --output report.md

# Fail a build when serious issues are found
npx @yoginetwork/auditor https://example.com --fail-on high
```

Accessibility and more performance checks need a real browser:

```sh
npm install -D @yoginetwork/auditor playwright
npx playwright install chromium
npx yogi-audit https://example.com --browser
```

## Use it in code

```js
import { auditSite } from '@yoginetwork/auditor';

const { report, businessConsistency, limitations } = await auditSite('https://example.com', {
  maxPages: 25,
  categories: ['local-seo', 'technical-seo'],
});

console.log(report.summary.bySeverity);
console.log(businessConsistency?.phone.status);
```

## What it checks

| Area | Examples |
|---|---|
| Local SEO | Name, phone and address consistency, opening hours, LocalBusiness schema, maps links |
| Technical SEO | Titles, descriptions, canonicals, redirects, sitemaps, image alt text |
| Structured data | Missing or invalid properties |
| Performance | Server response time, resource limits |
| Accessibility | Contrast, labels, landmarks (browser mode) |
| Tracking | Duplicate GA4 or GTM tags, possible personal data |
| Conversion | Calls to action, forms, contact links |

Every report lists what was not checked, so nothing is counted as passed by mistake.

## What's in this repository

| Folder | Contents |
|---|---|
| `packages/auditor` | The npm package and `yogi-audit` command |
| `packages/core`, `packages/rules` | Audit engine and rules |
| `packages/crawler`, `packages/browser`, `packages/collectors` | Page crawling and evidence collection |
| `apps/chrome-extension` | Local Business Auditor for Chrome (in development) |
| `apps/psi-api` | PageSpeed Insights service used by the extension |

## Development

```sh
pnpm install
pnpm typecheck
pnpm test
```

## Links

- npm: [@yoginetwork/auditor](https://www.npmjs.com/package/@yoginetwork/auditor)
- Website: [yoginetwork.in](https://yoginetwork.in)
- Problems and ideas: [GitHub issues](https://github.com/aviroy619/YogiNetwork-Auditor/issues)

## Licence

ISC © Yogi Network
