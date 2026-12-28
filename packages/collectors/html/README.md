# @yoginetwork/collector-html

Static HTML evidence collector. It converts an existing `CrawlReport` into the
normalized evidence shapes the audit rules already consume, using Cheerio.

```ts
import { Crawler } from '@yoginetwork/crawler';
import { collectHtmlEvidence } from '@yoginetwork/collector-html';

const crawl = await new Crawler().crawl('https://example.com/', { mode: 'site' });
const evidence = collectHtmlEvidence(crawl);

const report = await engine.run({
  target: { url: crawl.startUrl },
  data: evidence.auditData,
});
```

## Guarantees

- No page is fetched twice: only `CrawlReport.pages[].html` is parsed.
- Evidence is kept separate from audit decisions; no findings are produced here.
- Missing measurements are omitted (`undefined`) or marked as unverified, never invented.
- Browser-only observations (visibility, layout, tag firing, consent, Core Web Vitals)
  are listed in `dataset.unverified`.
- Every page carries provenance, field confidence and limitations
  (`truncated`, non-HTML, JavaScript-rendered content not seen, ...).
- Orphan status is only asserted when crawl coverage is sufficient.
- Sitemap evidence is only populated when the crawler returned `<loc>` values.

`dataset.auditData` contains the exact keys `technicalSeo`, `localSeo`,
`conversion`, `schema`, `tracking` and `performance` expected by the existing
rule packages.
