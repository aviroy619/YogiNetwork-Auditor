# PageSpeed Insights API: existing two-Caddy deployment

The extension runs unlimited local audits without this service. A PageSpeed test sends the selected page URL to Google only after the user clicks Run PageSpeed Test. The Google API key stays in the server's ignored `.env` file. Anonymous installation IDs are not authentication; installation, verified client-IP, and global quotas provide layered abuse protection.

## Network and configuration

`compose.yaml` connects the API to the existing external `dofollo-net` bridge with the unique alias `yoginetwork-psi-api`. Its port 8080 is exposed only inside Docker. Redis is on the Compose-only `psi-private` network with no published ports, append-only persistence in the `redis-data` volume, and a health check. Both containers restart automatically. The API health check requires Redis and a non-placeholder Google key.

The Dockerfile uses the repository's pinned pnpm version and frozen lockfile, builds the API TypeScript, and uses `pnpm deploy --legacy --prod` to copy production dependencies into the runtime image. `.dockerignore` excludes `.env`, build output, test screenshots, and local modules from the build context. Confirm that no other container on `dofollo-net` uses the `yoginetwork-psi-api` alias before startup.

The existing public Caddy Swarm service `YN_STACK_rl-caddy` connects to `internal-caddy:80` over `proxy-overlay`. The existing `internal-caddy` container connects to both `proxy-overlay` and `dofollo-net`, so its new `http://api.yoginetwork.in` route can proxy to `yoginetwork-psi-api:8080`. Merge the examples into the existing files:

- Public: `/opt/stacks/rabbitloader-saas/caddy/Caddyfile` — see `caddy-public.conf.example`.
- Internal: `/opt/stacks/internal-caddy/caddy/Caddyfile` — see `caddy-internal.conf.example`.

The public site block deliberately has no `tls` directive. Confirm that this public Caddy instance can obtain and renew an automatic certificate for `api.yoginetwork.in` before applying the route. Do not reuse a certificate or secret for another domain. Both proxy read timeouts are 140 seconds, above the 120-second PSI timeout.

## Client IP trust across the two proxies

`internal-caddy` currently has `172.30.2.30` on `dofollo-net` and `10.0.3.4` on `proxy-overlay`. The API's `TRUSTED_PROXY_IPS` is set to **only** `172.30.2.30` in `.env.example`; the deployed `.env` remains editable if that container IP changes. The API accepts `X-Real-IP` only from this exact socket peer and only as a single valid IP address. A direct request from any other container cannot set its quota identity by sending forwarding headers.

The public Caddy route overwrites client-supplied `X-Forwarded-For`, `X-Real-IP`, and `X-Verified-Client-IP` with its observed direct peer. It removes Cloudflare client-IP headers until Cloudflare's edge addresses and forwarding behavior have been verified. The internal route uses a `remote_ip` matcher to accept the verified header only from authorized public Caddy peer IPs on `proxy-overlay`. It rejects other direct peers and rewrites `X-Real-IP` before forwarding to the API. The matcher placeholder **must** be replaced with the actual source IP(s) seen by `internal-caddy`; `10.0.3.4` is the internal Caddy's own overlay address, not the public peer. No global `trusted_proxies` setting or existing route needs to change. Never use `trusted_proxies 0.0.0.0/0`.

Swarm ingress can make public Caddy's `{remote_host}` a gateway or ingress-node address rather than the browser's address. If that happens, several users share one IP quota even though forwarding is safe. Do not claim per-client enforcement until two requests from distinct external networks are shown to arrive with different `X-Verified-Client-IP` values at internal Caddy and different derived client IPs at the API. The backend unit tests cover distinct valid client IPs and rejected spoofed headers, but cannot verify the production Swarm path. Correct the ingress source-IP path or configure an explicitly trusted upstream mechanism before relying on `DAILY_IP_LIMIT`.

If Cloudflare is enabled later, `{remote_host}` becomes a Cloudflare edge IP. Continue to ignore client-supplied `CF-Connecting-IP` until requests are proven to originate from Cloudflare's published IP ranges and the edge route explicitly validates and overwrites its verified-client header. Re-test with two client networks after that change. Installation and global quotas remain effective while per-client IP behavior is under verification.

## Preparation commands on the Linux server

These commands assume the existing Git, Docker Engine, Compose plugin, public Caddy service, and internal Caddy container. They are for an operator to run after review; this repository does not deploy itself.

```sh
git clone https://github.com/aviroy619/YogiNetwork-Auditor.git /opt/websites/YogiNetwork-Auditor
cd /opt/websites/YogiNetwork-Auditor/apps/psi-api
cp .env.example .env
chmod 600 .env
sed -i 's|^ALLOWED_ORIGIN=.*|ALLOWED_ORIGIN=chrome-extension://lliiegbjdjmpepfdpcpcgnemmmjjkbcb|' .env
${EDITOR:-vi} .env
docker inspect internal-caddy --format '{{with index .NetworkSettings.Networks "dofollo-net"}}{{.IPAddress}}{{end}}'
docker network inspect dofollo-net --format '{{.Name}} {{.Driver}}'
docker compose -p yoginetwork-psi -f compose.yaml config --quiet
docker compose -p yoginetwork-psi -f compose.yaml build
```

Enter the real Google key manually before starting; the checked-in value is intentionally a placeholder. For an existing checkout, run `git pull --ff-only` at its root instead of cloning. When the extension gets a Chrome Web Store ID, change only `ALLOWED_ORIGIN` in `.env`, then recreate the API container; no backend rebuild is needed.

Firefox gives the extension a different random origin on every computer. To accept the Firefox version, add `moz-extension://*` to `ALLOWED_ORIGIN`, separated by a comma. Every Firefox extension can then reach the API, and the daily limits still apply.

After the two Caddyfiles and TLS have been checked, start with `docker compose -p yoginetwork-psi -f compose.yaml up -d`. Check `docker compose -p yoginetwork-psi -f compose.yaml ps` and `curl -fsS https://api.yoginetwork.in/health`. There is no host loopback port for a direct host `curl`. Validate and reload each existing Caddy instance using its current stack management workflow; neither Caddy service is created or replaced by this Compose file.

## Data and quotas

Daily UTC limits default to 10 per installation, 30 per verified client IP, and 1000 globally. A mobile or desktop cache miss consumes one credit. Redis atomically reserves credits, refunds failed Google requests, caches successful results for 24 hours, and shares concurrent requests for the same normalized URL and strategy.
