# PageSpeed Insights API deployment

The Chrome extension's local audits remain unlimited without this service. A PageSpeed test sends the current page URL to Google only after the user clicks the test button. The Google API key belongs only in this server's ignored `.env` file. Anonymous installation IDs can be reset or forged; per-installation, per-IP and global quotas provide layered abuse protection, not strong authentication.

## Configuration

The checked-in `.env.example` documents all settings. Create `.env` on the server and enter the Google API key manually. `GOOGLE_PSI_API_KEY=replace-with-server-side-key` is intentionally a placeholder; `/health` returns 503 until it is replaced. `ALLOWED_ORIGIN` must be the exact `chrome-extension://<32-letter-id>` origin. The locally installed development extension currently has ID `lliiegbjdjmpepfdpcpcgnemmmjjkbcb`, confirmed from Chrome's local extension record. Update this one environment value to the Chrome Web Store ID after publication. Rebuilding the backend is unnecessary for that change; restart its container.

Daily UTC limits are 10 per installation, 30 per client IP and 1000 globally. A mobile or desktop cache miss costs one credit. Redis atomically reserves credits, releases them after failed Google requests, stores successful results for 24 hours and shares in-flight requests for the same URL and strategy. The Google request timeout is 120 seconds.

The API port is published only on the host loopback interface (`127.0.0.1:8080`). Redis publishes no host port and persists its append-only log in the named `redis-data` volume. Both services have health checks. The existing Caddy server should proxy `api.yoginetwork.in` to the loopback port; add the site block from `caddy.conf.example` to the existing Caddyfile. Its 135-second upstream read timeout exceeds the 120-second PSI timeout. Do not install a second proxy.

## Commands on the Linux server

These commands assume a fresh checkout, Git, Docker Engine with the Compose plugin, and an existing Caddy installation. Run them as a user with Docker access. Do not copy a local `.env` or commit it.

```sh
git clone https://github.com/aviroy619/YogiNetwork-Auditor.git
cd YogiNetwork-Auditor/apps/psi-api
cp .env.example .env
chmod 600 .env
sed -i 's|^ALLOWED_ORIGIN=.*|ALLOWED_ORIGIN=chrome-extension://lliiegbjdjmpepfdpcpcgnemmmjjkbcb|' .env
${EDITOR:-vi} .env
docker compose -f compose.yaml config --quiet
docker compose -f compose.yaml build
docker compose -f compose.yaml up -d
docker compose -f compose.yaml ps
curl -fsS http://127.0.0.1:8080/health
```

Set the real Google key and correct extension origin in `.env` **before** `up -d`. Set `TRUSTED_PROXY_IPS` to the source IP the API container sees for connections from host Caddy. On a normal Compose bridge this is the bridge gateway, which can be read after startup with:

```sh
docker inspect "$(docker compose -f compose.yaml ps -q api)" --format '{{range .NetworkSettings.Networks}}{{.Gateway}}{{end}}'
```

After entering that value in `.env`, apply it with `docker compose -f compose.yaml up -d --force-recreate api`. Until this is configured, the service still enforces installation and global limits, but all Caddy requests may share one IP quota.

Add `caddy.conf.example` to the existing Caddyfile, validate with `caddy validate --config /etc/caddy/Caddyfile`, and reload with `sudo systemctl reload caddy`. Confirm public routing with `curl -fsS https://api.yoginetwork.in/health`. Do not use `curl` to run a PSI test unless you intend to spend a credit and send its URL to Google.

For an existing checkout, use `git pull --ff-only` in the repository root before the Compose commands. To switch to the eventual published extension ID, edit only `ALLOWED_ORIGIN` in the server's `.env`, then run `docker compose -f compose.yaml up -d --force-recreate api`.
