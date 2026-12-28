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

Do **not** trust arbitrary incoming `X-Forwarded-For` or `X-Real-IP` values. Public Caddy should use its normal `reverse_proxy` forwarding behavior; the internal Caddy route overwrites `X-Real-IP` with its own `{client_ip}` value. Until the direct public-Caddy peer addresses are verified and explicitly trusted by internal Caddy, `{client_ip}` is the direct public-Caddy address. This is the safe fallback, but many users will share one IP quota.

Before enabling per-client IP quotas on production:

1. Verify the actual direct peer IP address or addresses seen by `internal-caddy` for traffic from `YN_STACK_rl-caddy` on `proxy-overlay`. Inspect the proxy containers and internal Caddy access logs; do not infer trust solely from a network's broad private CIDR.
2. Merge `trusted_proxies static <verified-public-caddy-IP/32> ...` and `trusted_proxies_strict` as separate directives inside `servers` in the **existing** internal Caddy global options block, using the syntax supported by the installed Caddy version. Do not create a second global options block. Verify `{client_ip}` with requests from separate client IPs.
3. Obtain the `internal-caddy` address on `dofollo-net` with `docker inspect internal-caddy --format '{{with index .NetworkSettings.Networks "dofollo-net"}}{{.IPAddress}}{{end}}'`. Put only this exact direct-peer address in the API's `TRUSTED_PROXY_IPS` setting. Restart the API container after changing `.env` or after the internal Caddy address changes.
4. Verify that the API sees distinct client IPs through the two-layer chain before relying on `DAILY_IP_LIMIT`. Until then, keep `TRUSTED_PROXY_IPS` empty; installation and global quotas still apply.

The API accepts an `X-Real-IP` value only from an exact `TRUSTED_PROXY_IPS` socket peer and only when the value is a single valid IP address. It never reads arbitrary forwarded chains directly.

## Preparation commands on the Linux server

These commands assume the existing Git, Docker Engine, Compose plugin, public Caddy service, and internal Caddy container. They are for an operator to run after review; this repository does not deploy itself.

```sh
git clone https://github.com/aviroy619/YogiNetwork-Auditor.git /opt/stacks/yoginetwork-auditor
cd /opt/stacks/yoginetwork-auditor/apps/psi-api
cp .env.example .env
chmod 600 .env
sed -i 's|^ALLOWED_ORIGIN=.*|ALLOWED_ORIGIN=chrome-extension://lliiegbjdjmpepfdpcpcgnemmmjjkbcb|' .env
${EDITOR:-vi} .env
docker network inspect dofollo-net --format '{{.Name}} {{.Driver}}'
docker compose -f compose.yaml config --quiet
docker compose -f compose.yaml build
```

Enter the real Google key manually before starting; the checked-in value is intentionally a placeholder. For an existing checkout, run `git pull --ff-only` at its root instead of cloning. When the extension gets a Chrome Web Store ID, change only `ALLOWED_ORIGIN` in `.env`, then recreate the API container; no backend rebuild is needed.

After the two Caddyfiles and TLS have been checked, start with `docker compose -f compose.yaml up -d`. Check `docker compose -f compose.yaml ps` and `curl -fsS https://api.yoginetwork.in/health`. There is no host loopback port for a direct host `curl`. Validate and reload each existing Caddy instance using its current stack management workflow; neither Caddy service is created or replaced by this Compose file.

## Data and quotas

Daily UTC limits default to 10 per installation, 30 per verified client IP, and 1000 globally. A mobile or desktop cache miss consumes one credit. Redis atomically reserves credits, refunds failed Google requests, caches successful results for 24 hours, and shares concurrent requests for the same normalized URL and strategy.
