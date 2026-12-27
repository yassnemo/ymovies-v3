# Deployment

## Cloudflare Workers

Build and deploy with the Cloudflare adapter. `wrangler.jsonc` attaches `ymovies.yerradouani.me` and enables the `workers.dev` test URL.

```sh
npm ci
npx wrangler login
npm run deploy:cloudflare
```

Copy the existing production settings to the Worker's Variables and Secrets. Set `TMDB_API_KEY` or `TMDB_BEARER_TOKEN`, `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `PUBLIC_SUPABASE_URL`, and `PUBLIC_SUPABASE_ANON_KEY`. Include `RECOMMENDATION_SERVICE_URL` and `RECOMMENDATION_SERVICE_TOKEN` if the Python service is configured. The Worker uses the existing Neon database over HTTP. Keep the production Supabase site URL and callback allowlist for `ymovies.yerradouani.me`.

Run the SEO smoke test against the `workers.dev` URL. The preview should send `X-Robots-Tag: noindex, follow` and render production canonical URLs. The catalog flag verifies server-rendered movie, series, provider and genre pages and dynamic sitemap entries.

```sh
TEST_BASE_URL=https://<worker-url> SEO_SMOKE_PREVIEW=1 SEO_SMOKE_REQUIRE_CATALOG=1 npm run test:seo
```

Check `/api/health`, `/api/tmdb/movie/550`, and sign-in, watchlist and watch history with a test account. If a Worker release needs to be reverted, use `npx wrangler rollback` to restore a previous Worker version. [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)

When taking over a hostname from another host, deploy to `workers.dev` with the custom domain omitted from `routes`, then verify the preview. Record the old DNS settings and remove the conflicting DNS record for the exact hostname in the Cloudflare dashboard. Restore the route in `wrangler.jsonc` and run `npx wrangler triggers deploy --config wrangler.jsonc` to attach the tested Worker version. [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)

Run the same SEO smoke test on `https://ymovies.yerradouani.me` with `SEO_SMOKE_PREVIEW` unset. Check that Cloudflare security and crawl settings allow verified Googlebot through and that the production hostname serves the app's `/robots.txt`. Preserve the existing Search Console verification and sitemap URL. After the cutover, use URL Inspection on the homepage and a title detail page and monitor crawl errors and indexing. [Google Search Central hosting migration guide](https://developers.google.com/search/docs/crawling-indexing/site-move-no-url-changes)

## Vercel

Import the repository as a SvelteKit project. Use `npm ci` and `npm run build`. Vercel supplies `VERCEL`, so `vite.config.ts` selects the Vercel adapter. Let the adapter manage deployment output.

Set the environment variables described in [installation](../setup/INSTALLATION.md) in the project's hosting settings. Add the production Supabase auth callback and recovery URLs to the redirect allowlist.

## Node / Heroku

Use Node.js 22.12+ and run `npm ci`, `npm run build`, and `npm start`. The Node adapter writes the server to `build/index.js`. Set `ORIGIN` to the site's public origin and `PORT` to its listening port. Deploy the entire build and runtime npm dependencies. `Procfile` uses `npm start`.

Keep `VERCEL` unset on Node hosts. Never set `NODE_ENV` in a Vite environment file; the build command sets it.

## Optional Python service

Deploy `recommendation_service/` as a separate HTTP service with Python 3.12. Install its `requirements.txt` and run `gunicorn app:app --bind 0.0.0.0:$PORT --workers 2 --timeout 120` from that directory. A Heroku worker is not an HTTP service; it needs its own web deployment.

Set `TMDB_API_KEY` and a long random `RECOMMENDATION_SERVICE_TOKEN` on the Python service. Set the same token and `RECOMMENDATION_SERVICE_URL` on the web app. Remote service URLs must use HTTPS; HTTP is accepted for loopback development. The health endpoint is public, but recommendation endpoints require the bearer token. Without web configuration, the app uses its TypeScript recommendation engine.

## Public identity

The canonical origin is `https://ymovies.yerradouani.me`, configured in `src/lib/site.ts`. Preview deployments send `X-Robots-Tag: noindex`. The production sitemap is `/sitemap.xml` in the existing Search Console property.

The site uses CSP and response security headers. A custom Supabase domain needs its HTTPS and WebSocket origins added to `connect-src` in `vite.config.ts`. Verify sign-in and trailer playback after changing the policy.

## Verify

Check `GET /api/health` for `framework: "sveltekit"`, browse `/movies`, open a movie and TV detail, and test sign-in callbacks with a real configured account. Public TMDB data uses the same-origin `/api/tmdb/...` gateway. Protected APIs require a valid Supabase bearer token.
