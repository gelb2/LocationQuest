# LLM Key Management Canonical Spec

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../LLM-SECRET-CANON.md)

[Canonical Spec](CANONICAL.en.md#document-tiers) · [PRD LQ-06](PRD.en.md#first-trial-scope)

Follow [LQ-06 in the PRD](PRD.en.md#first-trial-scope). Apply the same rules to LLM API keys and OAuth tokens for participants, the company, and developers.

## Storage and Injection

| Item | Rule |
| --- | --- |
| Company and developer keys | Inject keys from an approved secret store into server-only environment variables at runtime, or retrieve them from a secrets management service on the server. Repository environment variable examples must contain only variable names and empty values. |
| Participant keys | The host manages existing accounts in the AI app. Authorize LocationQuest sign-in and HTTP MCP access separately. Define a revocation procedure before storing service credentials needed to keep a connection active in a secret store or encrypted server-side storage. |
| All keys and tokens | Never store them in plaintext. Keep actual values out of source code, configuration files, Git history, databases, backups, cookies, browser storage, logs, errors, and production captures. Also keep them out of web code and bundles, initial values in HTML, API responses, public environment variables, and URLs. Never put secrets in Next.js `NEXT_PUBLIC_` variables or in settings exposed at build time. |

Set the company key for web chat, `ANTHROPIC_API_KEY`, only as a server-only secret on the production host. The [environment variable table](INFRASTRUCTURE-MIGRATION-CANON.en.md#environment-variables-for-the-new-project) shows where it is now. The engine trims leading and trailing whitespace from the value. If the API rejects a request, the engine logs only the status, error type, and validation message on the server. It never logs the key or the conversation. [In-Web Chat](USER-LLM-CANON.en.md#in-game-web-chat)

HTTP MCP accepts only access tokens issued for its own resource. Never pass game sign-in sessions, external AI authentication tokens, or model API keys as tool inputs or results. The server checks authorized scopes and task ownership and removes authentication headers and raw authorization codes from logs. [Participant AI Integration Canonical Spec](USER-LLM-CANON.en.md)

## Verification and Exposure Response

- Use synthetic keys and provider test doubles in local tests. Verify that keys never appear on screen, in responses, or in the database when a mission belongs to someone else, authorization state mismatches or is reused, a quota runs out, or the provider returns an error. Verify that missing values or errors do not trigger calls to external models. [HTTP Check](../verification/check-web.py)
- Before release, verify that source code, build output, static HTML, API errors, and proxy and observability logs do not expose authentication values. The operations team checks access permissions for the secret store and the procedures for issuing, rotating, and revoking keys.
- Inject synthetic server secrets only into the build environment and inspect the Next.js static files and map files deployed to browsers. The check covers every name read by `src` that ends in `SECRET`, `KEY`, `TOKEN`, `PASSWORD`, `BEARER`, or `DATABASE_URL`, plus `OPENAI_API_KEY` and `LOCATIONQUEST_MCP_QA_BEARER`, which only tools read, and the owner connection variables `LQ_NEON_DATABASE_URL`, `LQ_NEON_DATABASE_URL_UNPOOLED`, `LQ_NEON_POSTGRES_URL`, `LQ_NEON_PGPASSWORD`, and `LQ_NEON_POSTGRES_PASSWORD`, which the Vercel Neon integration also injects into production functions. New server secrets whose names follow this rule are checked automatically without updating the list. [Build Check](../verification/check-private-build.mjs)
- If a key is exposed, revoke and replace it first. Review the provider’s usage history to determine the exposure period and check the charges. Remove any remaining traces from the repository, logs, and deployed copies, then run the checks again.
