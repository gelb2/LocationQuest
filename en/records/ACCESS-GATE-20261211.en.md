# Site Access Password Verification Record

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/ACCESS-GATE-20261211.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-11 · [LocationQuest PRD](../PRD.en.md)

Added a password check to the production site and enabled superadmins to change the password in operator settings. Verified page and file blocking, access approval, version changes, and attempt limits in a local production build. [Access password rules](../OPERATOR-SECURITY-CANON.en.md#site-access-password)

## Changes and Results

- The previous proxy ran only on pages that apply security policies and add visitor indicators. The new proxy also runs on API requests, maps, and static files. After approval, it redirects visitors to the landing page and prevents browsers and shared caches from storing protected responses. [Proxy](../../src/proxy.ts) · [Landing page delivery](../INFRASTRUCTURE-MIGRATION-CANON.en.md#visitor-home-screen)
- Migration 063 hashes the user-specified initial password and creates version 1. The web role can call the verification function and read the version and update timestamp. Applied the runtime grants in a disposable PostgreSQL 18.3 instance and confirmed that the web role could not query the hash or records directly and that the photo inspection role could not call the verification function. [Migration](../../db/migrations/063_access_gate.sql) · [Runtime grants](../../db/runtime-grants.sql)
- When the password is correct, the server issues a cookie valid for 30 days. For each client address, 5 incorrect attempts within 10 minutes trigger a 15-minute lockout. In both sequential and concurrent tests, the server rejected five attempts and returned 429 on the sixth. In the concurrent test, a correct password from a different address returned 200. Change, failure, and lockout records contained no entered passwords. [DB tests](../../verification/check-postgres.py) · [Record queries](../../src/features/operator-audit/web.server.ts)

## Local HTTP and Browser Tests

Verified with `next build --webpack` and `next start`, connecting to a disposable PostgreSQL 18.3 instance as the web role.

| Request | Response |
| --- | --- |
| Landing page and admin settings without a cookie | 307. The password entry page returned 200 and received the original path. |
| Leaderboard API, map HTML and data, and static images without a cookie | 401 |
| Health check, favicon, and MCP discovery document without a cookie | 200 |
| MCP tool request and OAuth authorization request without a cookie | MCP authentication returned 401, and OAuth redirected to the connection screen with 303 |
| Password verification request from another origin, incorrect password | 403 and 401, respectively |
| Verification with the user-specified initial password | 200. Confirmed `Max-Age=2592000`, `Secure`, `HttpOnly`, and `SameSite=Lax`. |
| Landing page, map files, and leaderboard API after approval | All returned 200. The prebuilt landing page returned `HIT` on the next request and returned 307 again when the cookie was omitted. |
| Change without an operator session, change with an editor session, confirmation mismatch | 401, 403, and 400, respectively |
| Change with a superadmin session | 200. The version increased from 1 to 2. Saving again with the previous version returned 409. |
| Existing cookie immediately after the change, access approved again with the new password | With the existing cookie, file requests returned 401 and page requests returned 307. Settings reopened with the new password and the existing operator session. |
| Existing cookie on a second server with a cache | 200 immediately after the change, 401 at 29 seconds after the change |
| Fifth failure and sixth attempt | 401 and 429, respectively. The 429 response included `Retry-After`. |

In Chromium at 390×844, verified switching between the numeric keypad and the text keyboard, and returning to the original URL after entering the password. The map iframe and tile worker sent the access cookie and each received 200. The map canvas opened, and the browser reported no Content Security Policy violations.

Unit tests for password hashing, cookie tampering, expiration, and return URLs passed, as did the PostgreSQL tests and checks for types, dependencies, map data, documentation, and writing. The default build stalled while reading dependency links outside the project folder, so the build used Next.js with Webpack. The repository has no separate lint command.

## Remaining Checks

- The full web test suite passed checks for map files, Content Security Policy, the visitor landing page, participant login with publish-only settings, and the basic MCP flow. The existing MCP test then stopped during temporary client deletion because a reference from a usage record introduced in 061 still existed. [Full web tests](../../verification/check-web.py) · [MCP test cleanup](../../verification/check_mcp_courses.py) · [AI usage records](../../db/migrations/061_ai_usage_logs.sql)
- Requested a photo recheck locally using valid scheduled-job credentials. The request returned 401 because it lacked an access cookie. The coordinator needs to verify the scheduled photo recheck route before deploying to production. [Current scheduled route](../../vercel.json) · [Runtime roles and scheduled jobs](../INFRASTRUCTURE-MIGRATION-CANON.en.md#2-initial-operations-and-vendor-dependencies)
- During the production rollout, the coordinator will verify the production DB migration, caching on production Vercel, and client address handling.
