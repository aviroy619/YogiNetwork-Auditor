# YogiNetwork Auditor

## Objective
Build a free website auditing ecosystem that detects and reports issues without modifying websites.

## Architecture
Hub: Shared TypeScript audit engine, data contracts, audit rules, crawler, browser collector and reporting.
Spokes: Desktop application, Chrome extension, CLI, NPM package, MCP server, WordPress plugin, Shopify app and optional REST API.

## Audit Modules
- Local SEO and business information consistency
- Conversion and usability
- Technical SEO
- Structured data
- Performance
- Accessibility
- Analytics and tracking

## Requirements
- No automatic fixes or website modifications
- No mandatory paid APIs or AI
- No mandatory backend or login
- Local data processing by default
- Evidence-based findings with severity and recommendations
- Shared audit rules across all products

## Technology
TypeScript, Node.js, pnpm workspaces, Cheerio, Playwright, Vitest, SQLite and IndexedDB where appropriate.

## Development Phases
1. Shared contracts, core engine and audit rules
2. Crawler, browser collector, reporting, CLI and NPM
3. Chrome extension, desktop application and MCP
4. WordPress and Shopify
5. Optional hosted API

## Business Objective
Generate organic visibility, brand awareness and qualified leads for YogiNetwork through useful free auditing tools.

## Chrome Extension Scope

- Product name: Local Business Auditor by Yogi Network.
- Audit the active page only. No website crawling, automatic fixes, form submissions or mandatory backend.
- Visible categories: Local SEO, SEO (on-page and technical), Schema, Performance, Accessibility, and Tracking. Conversion rules remain available to other products but are not part of this extension.
- Missing business details on an arbitrary page are informational, not confirmed issues. Only report supported, page-applicable findings.
- Local audits are unlimited and free. Optional Google PageSpeed Insights (PSI) tests require an explicit user action; the public URL is sent to Google.
- PSI returns genuine Lighthouse Performance, Accessibility, SEO and Best Practices scores for the chosen mobile or desktop strategy. Distinguish lab results from local browser measurements and field data. Never fabricate scores.

## Production Infrastructure

### Server and Repository

| Setting | Value |
|---|---|
| Provider | Hetzner |
| Hostname | productionmainHetzner1 |
| Public IPv4 | 95.217.229.92 |
| SSH user | abhi |
| Deployment | Docker Compose |
| Repository | https://github.com/aviroy619/YogiNetwork-Auditor |
| Production branch | main |
| Server checkout | /opt/websites/YogiNetwork-Auditor |
| PSI backend | /opt/websites/YogiNetwork-Auditor/apps/psi-api |
| Compose project | yoginetwork-psi |
| Git authentication | Dedicated read-only SSH deploy key |

Commit and push code from the development repository; the production server only pulls. Keep the private SSH key and all other credentials outside Git.

### Domains and DNS

- Website: yoginetwork.in (existing website, not part of this deployment).
- API: https://api.yoginetwork.in.
- DNS provider: Cloudflare.
- API DNS record: A, 95.217.229.92, DNS only, TTL Auto.
- Do not alter the main website's DNS or any unrelated domains.

### Docker Services

| Service | Container | Port |
|---|---|---|
| PSI API | yoginetwork-psi-api-1 | 8080 (internal) |
| Redis | yoginetwork-psi-redis-1 | 6379 (internal) |

- Compose configuration: apps/psi-api/compose.yaml; Docker build: apps/psi-api/Dockerfile.
- API alias: yoginetwork-psi-api; existing external bridge network: dofollo-net.
- Private network: yoginetwork-psi_psi-private; Redis is confined to this network.
- Persistent Redis volume: yoginetwork-psi_redis-data.
- Neither API nor Redis publishes a host port. Keep service health checks and restart policies.
- Use the existing reverse proxies rather than installing another proxy.

### Existing Two-Layer Caddy Reverse Proxy

| Setting | Public Caddy | Internal Caddy |
|---|---|---|
| Service/container | YN_STACK_rl-caddy (Swarm service) | internal-caddy |
| Active configuration | /opt/stacks/rabbitloader-saas/caddy/Caddyfile | /opt/stacks/internal-caddy/caddy/Caddyfile |
| Shared network | proxy-overlay | proxy-overlay |
| Observed overlay IP | 10.0.3.5 | 10.0.3.4 |
| Observed dofollo-net IP | Not attached | 172.30.2.30 |

Proposed routing: Internet → public Caddy (TLS) → internal-caddy:80 → yoginetwork-psi-api:8080.

- Use apps/psi-api/caddy-public.conf.example and apps/psi-api/caddy-internal.conf.example as deployment templates.
- Add dedicated api.yoginetwork.in routes only. Do not change existing application routes or global proxy settings.
- Verify that public Caddy can obtain a valid certificate for the new hostname; do not reuse another domain's TLS certificate. Automatic HTTPS is proposed, not yet verified.
- Public Caddy must overwrite client-supplied IP forwarding values. Internal Caddy must only accept the verified forwarding header from the authorized public proxy. The API must only trust the verified internal proxy socket IP.
- Observed Docker task IPs are not proof of request source IPs. Verify actual direct peers and real client IP forwarding from two distinct client networks. Swarm ingress can mask client addresses; Cloudflare proxying requires separate trust verification.
- Do not use blanket trusted_proxies 0.0.0.0/0. Reverify proxy IPs after container/task recreation.
- Back up both live Caddyfiles, validate changes and reload only the relevant proxies. Never restart unrelated services unnecessarily.

### Environment, Quotas and Secrets

Production configuration: /opt/websites/YogiNetwork-Auditor/apps/psi-api/.env (template: .env.example).

| Variable | Intended configuration |
|---|---|
| PORT | 8080 |
| REDIS_URL | redis://redis:6379 |
| GOOGLE_PSI_API_KEY | Server-side secret, manually provisioned |
| ALLOWED_ORIGIN | chrome-extension://<actual stable extension ID> |
| DAILY_INSTALLATION_LIMIT | 10 |
| DAILY_IP_LIMIT | 30 |
| GLOBAL_DAILY_LIMIT | 1000 (initial proposed limit; adjust to Google project quota) |
| PSI_TIMEOUT_MS | 120000 |
| TRUSTED_PROXY_IPS | Verified internal proxy IP only; currently observed 172.30.2.30 |

- Preserve any additional configuration variables defined by the implementation.
- Never place API keys in the extension, documentation, Git or logs. Keep .env private (mode 600).
- Daily windows use UTC. Redis stores quotas atomically and caches results for 24 hours by normalized URL and device.
- Each successful uncached mobile or desktop test consumes one credit. Cache hits and failed Google requests do not consume credits. Coalesce concurrent identical requests.
- Installation IDs are anonymous and can be reset or forged; IP and global limits are additional abuse controls, not strong authentication. Verify the actual proxy chain and daily quota behavior before public launch.

### Production Operations

Run server commands over SSH on productionmainHetzner1, not in Windows PowerShell.

Pull and rebuild after approval:

```bash
cd /opt/websites/YogiNetwork-Auditor && git pull --ff-only origin main && cd apps/psi-api && docker compose -p yoginetwork-psi up -d --build
```

Check status and logs:

```bash
cd /opt/websites/YogiNetwork-Auditor/apps/psi-api && docker compose -p yoginetwork-psi ps && docker compose -p yoginetwork-psi logs --tail=50 api
```

Check API connectivity from internal Caddy:

```bash
docker exec internal-caddy wget -S -O- http://yoginetwork-psi-api:8080/health
```

After public routing and TLS are activated, verify https://api.yoginetwork.in/health, both client IPs, spoofed forwarding header rejection, live PSI test results, cache hits and quotas.

## Project Status (2026-12-29)

Checked by reading the code at commit 1673479 on main. Nothing was built, run or tested during this check. Test results below are earlier reports.

Status words: **Done** = code exists and earlier tests were reported passing. **Verify** = built, never proven in real use. **Fix** = known defect. **Not started** = no code in the repository.

### Phase Status

| Phase | Item | Status |
|---|---|---|
| 1 | Contracts, core engine | Done |
| 1 | Rule packages: local SEO, conversion, technical SEO, schema, performance, accessibility, tracking | Done |
| 2 | Crawler (robots.txt, sitemaps, SSRF protection) | Done |
| 2 | Collectors: HTML, browser DOM, axe, Lighthouse | Done |
| 2 | Playwright browser audit (packages/browser) | Verify: Chromium integration tests are skipped unless YOGI_BROWSER_INTEGRATION=1 |
| 2 | Reporting (JSON and Markdown) | Done |
| 2 | CLI | Not started |
| 2 | NPM package | Not started: every package is private and there is no LICENSE file |
| 3 | Chrome extension, local audit and popup | Verify on real websites |
| 3 | Chrome extension, PageSpeed | Fix, then verify |
| 3 | MCP server | Not started |
| 3 | Desktop application | Windows app 1.0.0 built in apps/desktop (Electron, portable file ready; setup file is built on Windows). Unsigned. |
| 4 | WordPress plugin, Shopify app | Not started |
| 5 | Hosted PSI API code | Fix, then verify |
| 5 | Hosted PSI API deployment | Containers reported healthy; no public route yet |

### Chrome Extension: Done in Code

- Popup redesign: Start, Auditing, Results, PageSpeed and Can't audit screens.
- Issues grouped by rule, with affected-item counts, category chips and a severity filter.
- "Detected on page" card for business info, schema and tracking IDs; passed checks listed by category.
- Highlight on page, copy fix, JSON and Markdown export.
- Unreadable Cache-Control headers are no longer reported as missing.
- A phone number or email seen only in script source is Low / Review, not High.
- Conversion rules are not registered in the extension, as scoped. No Conversion chip is needed.

### Known Defects

| # | Area | Defect | Prompt |
|---|---|---|---|
| 1 | API | GET /v1/quota requires an Origin header. Chrome normally omits it on extension GET requests, so "credits left" would never appear. | 1 |
| 2 | API | Only one ALLOWED_ORIGIN is accepted, so the development and Web Store extension IDs cannot both work. | 1 |
| 3 | API | A duplicate request gives up after about 60 seconds, but a test may take 120. | 1 |
| 4 | API | Google errors are not logged, so live failures cannot be diagnosed. | 1 |
| 5 | API | The README uses the wrong server path and omits the Compose project name, which could start a second stack. | 1 |
| 6 | Extension | Pages with a query string (including utm tags) are rejected by the API for PageSpeed tests. | 2 |
| 7 | Extension | Switching Mobile/Desktop keeps showing the other device's scores. | 2 |
| 8 | Extension | Google's metrics and findings are returned but never displayed. | 2 |
| 9 | Extension | No link to Yogi Network anywhere, so it cannot generate leads. | 3 |

### Remaining Work, in Order

1. Prompts 1 and 2: fix the API and extension PageSpeed defects. Build and test locally, then push.
2. Deploy: confirm the server commit matches main, then check internal connectivity, add the internal Caddy route, then the public route and HTTPS.
3. Verify the live API:
   - https://api.yoginetwork.in/health returns 200 with a valid certificate.
   - Mobile and desktop tests return real scores; a repeat test is cached and uses no credit.
   - A failed test uses no credit; the 11th uncached test in a UTC day is refused.
   - Two different networks show different client IPs; a spoofed X-Real-IP is ignored.
4. Verify the extension on at least five real sites: local business, WooCommerce, Shopify, blog and a JavaScript-heavy site. Check all six categories, filters, highlight, exports and the Can't audit screen.
5. Prompt 3: Web Store readiness. Publish a privacy policy, create the listing, then add the store ID to ALLOWED_ORIGIN.
6. Prompt 4: CLI and NPM package.
7. Prompt 5: MCP server.
8. Desktop, WordPress and Shopify, each needing separate approval.

### Deployment Record

- Server repository cloned with a dedicated read-only key. Adaptation was reported at commit 8a30548; main is now 1673479. The commit on the server is unconfirmed.
- Docker image built on Hetzner; API and Redis containers reported healthy. The health check fails without Redis and a non-placeholder Google key, so both appear to be configured. The key itself is untested against Google.
- API DNS record created.
- The internal Caddy connectivity command returned no visible response and must be repeated.
- Internal and public Caddy routes, HTTPS, client IP forwarding and live Google requests are pending.
- No unrelated applications or routes should be modified.
