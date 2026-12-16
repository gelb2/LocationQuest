# Backend Security Test Record

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/SECURITY-PROBE-20261213.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-13 · [LocationQuest PRD](../PRD.en.md) · [Access Password Rules](../OPERATOR-SECURITY-CANON.en.md#site-access-password) · [Cloudflare R2 Map Storage](../INFRASTRUCTURE-MIGRATION-CANON.en.md#cloudflare-r2-map-storage)

The route that fetches Seoul map files from R2 forwarded all browser cookies and the `Authorization` header to map storage. It also forwarded write requests as received. We fixed both issues and added an overall limit on access password attempts. We found no requests that bypassed the access password gate, MCP permissions, or the admin API's role and origin checks.

## Test Environment

We used `next build` (with the local mock storage URL `http://127.0.0.1:43919`), `next start`, a disposable PostgreSQL 18 instance, all migrations, and test courses. The mock storage server recorded the method, path, headers, and body of each request it received. We sent no requests to the production site, production database, or public r2.dev endpoint. The photo URL tests made public DNS queries to resolve `nip.io` and `localtest.me`.

## Findings and Fixes

| No. | Request to reproduce | Impact | Fix |
| --- | --- | --- | --- |
| 1 | Send `GET /game-map/cities/seoul/x.json` with the access cookie, the `__Host-lq-session` and `__Host-lq-admin` cookies, `Authorization: Bearer …`, `Origin`, and `X-Forwarded-For` | The mock storage server received all cookies and the `Authorization`, `Origin`, and `X-Forwarded-For` headers unchanged. The proxy forwarded browser request headers to storage without an explicit list. | The proxy sends only `accept`, `accept-encoding`, `if-modified-since`, `if-none-match`, `range`, and `user-agent` to storage. Next.js 16.5.0 forwards all headers when no headers are set for forwarding (reproduced with a request without `Accept`), so the proxy always sets `accept`. After the fix, storage received no cookies or `Authorization`, `Origin`, or `X-Forwarded-For` headers from requests with or without `Accept`. [ddd5d1c9](https://github.com/gelb2/LocationQuest/commit/ddd5d1c9) · [Request Headers](../../src/shared/server/map-store/request.ts) |
| 2 | Send `POST`, `PUT`, `DELETE`, `PATCH`, and `OPTIONS /game-map/cities/seoul/x.json` with the access cookie, body `{"a":1}`, and `Origin: http://evil.example` | All five methods reached storage with the body, and the responses included `Vercel-CDN-Cache-Control: max-age=60`. | The proxy forwards only GET and HEAD to storage. For any other method, it returns `405` with `Allow: GET, HEAD` and disables caching. After the fix, all five methods returned 405, and the storage log contained only GET and HEAD. [ddd5d1c9](https://github.com/gelb2/LocationQuest/commit/ddd5d1c9) |
| 3 | Make 5 failed attempts from each of 6 distinct client address hashes, then try from a 7th address (calling the database function directly) | With 063, the 7th address still received the password hash and continued verification after 30 failed attempts. Changing client addresses let callers make unlimited attempts. | After 30 failures across all addresses in the past 10 minutes, the gate returns 429 for every address and skips password verification until the earliest of those failures is more than 10 minutes old. Existing cookies remain valid. After the fix, `retry_after` for the 7th address was 590–600 seconds. When we moved the failures to 11 minutes earlier, verification resumed. The same test failed on a database with only 063 applied. [ddd5d1c9](https://github.com/gelb2/LocationQuest/commit/ddd5d1c9) · [Migration 064](../../db/migrations/064_access_gate_ceiling.sql) |

The [map storage request tests](../../verification/check-map-store-request.test.mjs) cover 1 and 2. The access password section of the [PostgreSQL tests](../../verification/check-postgres.py) covers 3. The [gate bypass tests](../../verification/check_security_probe.py) run on every full web test run and cover 28 bypass requests as well as middleware bypass headers and methods. The [password and cookie unit tests](../../verification/check-site-access.test.mjs), which previously did not run in any suite, now run there too.

## Checks That Found No Issues

### Access Password Gate

- Path bypass checks covered `/API/rankings`, `/%61pi/rankings`, `//api/rankings`, `/api//rankings`, `/api/rankings;x`, `/_next/static/../../api/rankings`, `/_next/static/%2e%2e/%2e%2e/api/rankings`, `/.well-known/../api/rankings`, `/api/health/../rankings`, `/api/access%2f..%2frankings`, `/mcp/../api/rankings`, `/favicon.ico/../api/rankings`, and equivalent requests for `/admin`, `/game-map/index.html`, Seoul map files, `/_next/image`, and `/_next/data`. Every request returned 401, a 307 redirect to the password entry screen, 404, or a 308 redirect to normalize slashes. None returned 200.
- HEAD returned 307 for pages and 401 for APIs. OPTIONS, PUT, PATCH, DELETE, and POST returned 401. TRACE returned 500 because Next.js could not construct a request to pass to the proxy (the proxy code did not run).
- All requests with the `x-middleware-subrequest` bypass header (`middleware`, `proxy`, `src/proxy`, or `src/middleware`, each repeated five times) returned 401.
- All cookie forgery attempts returned 401. These included changing one character in the signature, incrementing the version by +1, incrementing the expiration by +1, omitting the signature, signing with a different key, using an expired cookie with a valid signature, using version 0, using a valid signature for the as-yet-unused version 2, changing the case of the cookie name, and omitting the `__Host-` prefix. When two cookies had the same name, the gate read the last value.
- After the super admin changed the password, opening the operator settings screen with the old cookie redirected to the password entry screen. Cookies expire after 30 days, and the signature covers the expiration.
- After five failed attempts, both the sixth attempt and an attempt with the correct password returned 429 with `Retry-After: 900`. Changing `X-Forwarded-For` or `X-Vercel-Forwarded-For` locally still hit the same lockout (production reads only the header set by Vercel).
- Arrays, objects, inputs over 4096 bytes, and inputs of 33 characters or more returned 400 or 413. A missing `Origin`, `null`, a different host, a trailing slash, or `Sec-Fetch-Site: cross-site` returned 403.
- The page replaced `next` with `/` when it received `//evil.example`, `/\evil.example`, `https://evil.example`, `/%2F%2Fevil.example`, `/%09/evil.example`, `/%5Cevil.example`, `/./%2F/evil`, or `/%2e%2e/%2fevil`. All remaining values were paths on the same site.
- With `Host: evil.example` and `X-Forwarded-Host: evil.example`, the redirect to the password entry screen still used the relative URL `/access?next=…`.
- Neither test password (the initial value or its replacement) appeared in server logs, access record rows, or the client bundle (`.next/static`). The map storage URL appeared only in the server middleware bundle.
- All page, API, map, and image responses to requests with the access cookie had `Cache-Control` and `Vercel-CDN-Cache-Control` set to `private, no-store`. Only `/_next/static` files with hashed names are publicly cached for 1 year.
- The proxy stripped the visitor home display header `x-lq-visitor-home` from incoming requests. Direct requests to `/visitor/…` returned 404.

### R2 Rewrite Route

- Path traversal checks using `seoul/../gwangju/x.json`, `%2e%2e`, `..%2f`, `.%2e`, `%3F`, `@`, `%40`, `%5c`, `...`, `seoulx`, and capitalized `Seoul` returned 404 or 401 before reaching storage. Requests with `//`, a trailing slash, `\`, or `x/..` received a 308 redirect to a normalized URL. Requests using `./x.json`, `?y=1`, or `#frag` went only to `/game-map/cities/seoul/x.json`. No request reached another city or bucket key.
- Seoul map requests without an access cookie returned 401 before reaching storage.

### MCP

- Resource binding checks returned 401 `INVALID_TOKEN` when we sent an operator resource (`/mcp/operator`) token to `/mcp`, a participant token to `/mcp/operator`, or a token combining `quest:read cms:draft` to `/mcp`.
- Calling `submit_photo` with account A's mission ID and account B's token returned `UNKNOWN_MISSION`. The course list returns only public participation courses and courses the caller has joined.
- Server-side photo URL requests returned `IMAGE_UNREACHABLE` for `localhost`, `127.0.0.1.nip.io`, `localtest.me`, `10.0.0.1.nip.io`, `169.254.169.254.nip.io`, `http://`, `[::1]`, `[::ffff:127.0.0.1]`, `0x7f000001`, `2130706433`, `127.1`, `file://`, port 8443, and URLs with user information.
- Malformed region codes and UUIDs triggered SDK input errors (-32602), and a SQL string in `kind` returned an empty result. A request for 30 places with 120-character names returned `UNKNOWN_PLACE`. An unknown tool returned -32602 `Unknown tool`. An unauthenticated request with a 5MB body returned 401 before the server read the body.
- OAuth returned `invalid_grant` for invalid codes and refresh tokens, rejected duplicate fields, and returned `invalid_request` for JSON bodies and form bodies over 4096 bytes. It rejected `javascript:` redirect URLs and registrations using the name `Claude` with a different host. Oversized registration bodies returned 413. Authorization requests with an invalid client went only to the connection screen. Error responses contained no stack traces or database messages.

### Admin API

- Roles — All 44 admin API requests returned 403 with a local session that had no roles.
- Origin — With a session that had every role, all 34 write requests returned 403 `ORIGIN_DENIED` when sent with `Origin: http://evil.example`, without `Origin`, or with `Sec-Fetch-Site: same-site`. Same-origin requests reached input validation (400·404).

## Production rollout

Apply migration 064 to the production database to enable the global access-code limit. Its function arguments and return values match 063, so it works with the previous code.

## Second review

While the game was paused, the AI app connection consent endpoint created one account, one session, and one connection approval per call, with no request limit. We applied the same per-network limit used by the other account creation paths. We found no successful bypasses while checking the new screens and game map for XSS, the admin login, and the dependencies.

We tested with the same setup (local `next start`, disposable PostgreSQL, and Playwright Chromium). We ran the game separately in paused mode (with `LOCATIONQUEST_FULL_GAME` unset) and full-game mode.

### Issue found and fix

| Reproduction request | Impact | Fix |
| --- | --- | --- |
| Register one client without an access cookie, then send `POST /api/oauth/consent` 30 times with the same authorization request (`allow: true`, with `Origin` set to the site URL) | In 0.3 seconds, the endpoint created 30 accounts, 30 participant sessions, 30 connection approvals, and 30 authorization codes. The endpoint was outside the access-code gate and had no rate limit. | Before creating an account, the endpoint now counts the request against the same `join` limit (3,000 per network per hour) as the other account creation paths (start without signing up, join with an invite code, and sign up for the first time). After the fix, five calls from the same network brought its count to 5. The next call from a network that had reached the limit returned 429 `TOO_MANY_REQUESTS`, and the account count stayed the same. [Consent endpoint](../../src/app/api/oauth/consent/route.ts) · [Regression test](../../verification/check_service_screens.py) · [Rate limit](../WEB-ARCHITECTURE-CANON.en.md#anonymous-accounts) |

### Checks that found no issues

- XSS — We inserted `<img src=x onerror=…><svg onload=…>"'></script><script>…</script>javascript:…` as a place name, `<img src=x onerror=…>` as a course (program) name, and `"><svg onload=…>` as a nickname directly into the database. We opened the home screen, courses, missions, My Record, rankings, place report search (using the same string as the search term), chat, the game map (`run=`·`name=`), and the access-code screen (`next=`). The counts were 0 for scripts executed and dialogs opened, and 0 for elements created. The strings appeared as text. The structured data (JSON-LD) containing the place name replaced `<` with `<`, so `</script>` did not close the script element.
- CSP — On each page above, we inserted an `<img onerror>` element and a `javascript:` link directly into the document and clicked the link. Neither executed on the participant screens (nonce and `strict-dynamic`) or the game map (`script-src 'self'`). The browser reported `script-src-attr` and `script-src-elem` violations.
- Ad SVGs — We placed an SVG containing `onload` and `<script>` in `/game-map/ads/` and opened its URL directly. The map CSP blocked both. Loading it the same way as the map code (`new Image()`) displayed the image without running the script. The repository’s SVGs under `public/` consisted of 350 road segments (numeric path data only) and map files, all without `<script>`.
- UI code — `src` and `game-map/src` contained no `innerHTML`, `insertAdjacentHTML`, `outerHTML`, or `DOMParser`. The game map sets text with `textContent`. The UI turns only `http(s)` URLs from data into links (URLs in chat replies).
- Admin login — Each login issued a new random token, and a cookie value chosen by an attacker returned 401 (no session fixation). Reusing a logged-out session returned 401, while another session for the same account stayed active. A logout request from another site’s origin returned 403. After we changed the password with the password command, other sessions returned 401. The old password returned 401, and the new password returned 200.
- Brute force — We submitted incorrect passwords from 12 networks. Starting with the 11th attempt, requests returned 429, including a subsequent attempt with the correct password. After the 5-minute window elapsed, the hourly limit of 20 attempts per username returned 429 again. Changing the username’s capitalization or whitespace hit the same limit. Of 8 incorrect authenticator app codes, only the first 5 counted.
- AI app connection CSRF — Consent requests with another site’s `Origin`, with `Sec-Fetch-Site: cross-site`, without `Origin`, or with a `text/plain` body all returned 403. A page on another site therefore could not create a connection without the user’s knowledge.
- Dependencies — `npm audit` found 0 known vulnerabilities in both the root lockfile (357 packages including workspaces) and the `game-map` lockfile (2026-12-13).
