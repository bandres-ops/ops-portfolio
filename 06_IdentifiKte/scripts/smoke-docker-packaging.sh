#!/usr/bin/env bash
set -euo pipefail

project_root=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
stamp="$(date +%s)-$$"
admin_image="identifikte-admin:packaging-${stamp}"
api_image="identifikte-api:packaging-${stamp}"

if ! command -v docker >/dev/null; then
  printf 'Docker is required to build and run the packaging smoke test.\n' >&2
  exit 127
fi
docker info >/dev/null
docker build --pull --no-cache -f "$project_root/identifikte-admin/Dockerfile" -t "$admin_image" "$project_root"
docker build --pull --no-cache -f "$project_root/identifikte-events-api/Dockerfile" -t "$api_image" "$project_root"

# No host mounts, published ports, production credentials or external network.
docker run --rm --network none --entrypoint /bin/sh "$admin_image" -ec '
  nginx -t
  nginx
  wget -q -O /tmp/index.html http://127.0.0.1/
  grep -q "<html" /tmp/index.html
  wget -q -O /tmp/login.html http://127.0.0.1/login
  cmp /tmp/index.html /tmp/login.html
  asset=$(sed -n '\''s/.*<script[^>]*src="\([^"]*\)".*/\1/p'\'' /tmp/index.html | head -n 1)
  test -n "$asset"
  wget -q -O /tmp/entry.js "http://127.0.0.1${asset}"
  test -s /tmp/entry.js
  echo "PASS: Nginx serves /, SPA /login and the compiled JavaScript entry."
'

# Load the complete Express route graph and renderer with production node_modules.
# Liveness is tested without starting workers or contacting a database/provider.
docker run --rm --network none --entrypoint node \
  -e NODE_ENV=test -e PORT=3000 -e USE_REDIS=false -e EMAIL_ENABLED=false \
  -e DATABASE_URL=postgresql://packaging:synthetic@127.0.0.1:1/packaging_test \
  -e JWT_SECRET=packaging-synthetic-access -e JWT_REFRESH_SECRET=packaging-synthetic-refresh \
  -e FRONTEND_URL=http://localhost:5173 -e LOG_LEVEL=silent \
  "$api_image" -e '
    const assert = require("node:assert/strict");
    const app = require("./src/app");
    assert.equal(typeof require("./src/services/cardPrintRenderer").renderCardSvg, "function");
    const server = app.listen(0, "127.0.0.1", async () => {
      try {
        const base = "http://127.0.0.1:" + server.address().port;
        const response = await fetch(base + "/health/live");
        assert.equal(response.status, 200);
        assert.equal((await response.json()).status, "ok");
        const panel = await fetch(base + "/saas-panel/");
        assert.equal(panel.status, 200);
        assert.match(panel.headers.get("content-type"), /text\/html/);
        console.log("PASS: API route graph, shared renderer, liveness and SaaS panel HTML.");
      } catch (error) {
        console.error(error);
        process.exitCode = 1;
      } finally {
        server.close();
        await require("./src/config/database").pool.end();
      }
    });
  '
printf 'Validated images: %s %s\n' "$admin_image" "$api_image"
