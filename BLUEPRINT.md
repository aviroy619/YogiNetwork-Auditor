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

### Deployment Status (2026-12-29)

- Implemented code pushed to main, with deployment adaptation reported at commit 8a30548.
- Repository cloned successfully using a dedicated read-only key.
- Docker image built successfully on Hetzner; API and Redis containers both reported healthy.
- API DNS record created.
- Internal Caddy connectivity command returned no visible response: HTTP status and response still require verification.
- Public and internal Caddy routes, valid HTTPS, actual proxy peer/client IP verification, and live Google PSI requests remain pending.
- No unrelated applications or routes should be modified.
