# @yoginetwork/auditor

Read-only website audits for Node.js and the `yogi-audit` command. Learn more at [Yogi Network](https://yoginetwork.in).

Install with `npm install @yoginetwork/auditor`. Browser mode additionally needs `npm install -D playwright`.

Use `yogi-audit --help` for all options. Audits crawl the whole site by default, up to 25 pages; use `--page` for one page. `--category` accepts `local-seo`, `technical-seo`, `structured-data`, `performance`, `accessibility`, `analytics`, or `conversion`. Browser mode requires Playwright and Chromium: `npm install -D playwright && npx playwright install chromium`. Browser audits render at most five pages.

Examples:

```js
import { auditSite } from '@yoginetwork/auditor';
await auditSite('https://example.com');
await auditSite('https://example.com', { site: true, maxPages: 100 });
await auditSite('https://example.com', { browser: true });
await auditSite('https://example.com', { categories: ['technical-seo', 'structured-data'] });
```

```sh
yogi-audit https://example.com --format text
yogi-audit https://example.com --site --max-pages 25 --format json --output report.json
yogi-audit https://example.com --browser --format md
```

HTML mode checks static HTML evidence. Site mode crawls multiple pages. Browser mode adds rendered accessibility, conversion, measured performance and analytics evidence. Without browser mode, accessibility and measured performance remain explicitly unchecked.

Exit codes: `0` success, `1` when `--fail-on` is reached, and `2` for invalid input or an audit failure.

About Yogi Network: [Yogi Network](https://yoginetwork.in) builds read-only tools for understanding website quality.
