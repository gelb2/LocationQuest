# Participant AI Record: Technical Review, Testing, and Real-Account Verification

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/USER-LLM-RECORD-20261207.md)

[Record](../CANONICAL.en.md#document-tiers) · Moved from the canonical spec during cleanup on 2026-12-07 · [LocationQuest PRD](../PRD.en.md) · Current rules: [Participant AI Integration Canonical Spec](../USER-LLM-CANON.en.md)

## Technical Review (2026-12-06)

At the user's request, we conducted a separate technical review of the MCP integration against the MCP 2026-07-28 guidance on authorization, Streamable HTTP, and security best practices, as well as the official Claude and ChatGPT documentation. The review confirmed that the integration correctly stores only hashes, uses PKCE S256, binds tokens to `resource`, matches redirect URIs exactly, rotates refresh tokens, avoids token passthrough, uses stateless JSON transport, and handles 401 responses and `WWW-Authenticate`. The updated rules are in the canonical spec's [Security and Compatibility Rules](../USER-LLM-CANON.en.md#security-and-compatibility-rules).

- **Remaining features (S5·M4·L5·L11, 2026-12-06).** We added [production MCP](../USER-LLM-CANON.en.md#operator-mcp) (including the H3 conditions), [Client ID Metadata Documents](../USER-LLM-CANON.en.md#client-id-metadata-documents), `outputSchema`, length limits, error logging, an account-bound signature for `check_plan`, ChatGPT's `_meta["mcp/www_authenticate"]`, and tests for the 2026-07-28 format. [Review Checklist Checks](../../verification/check_mcp_review.py)

No code items remain. The product team added social sign-in, guidance for anonymous accounts, and permission toggles to the connection screen ([Connection Screen and My Record](../USER-LLM-CANON.en.md#connection-screen-and-my-records)). At the user's request on 2026-12-06, we opened the production domain, resolving the domain portion of C1 ([Current Production Candidates](../INFRASTRUCTURE-MIGRATION-CANON.en.md#current-production-candidate)). At the user's request, we enabled MCP in production on 2026-12-07 at 02:20.

- **Rate limits (H2·L2).** Token requests are limited to 3,000 per hour per client (per network if the client ID is missing or is a document URL). Registration is limited to 300 per hour per network. AI apps share outbound addresses. The MCP endpoint counts up to 3,000 401 responses per hour per network. On 2026-12-06, we raised the previous limits of 120 token requests and 300 401 responses. Token exchanges and hourly refreshes for 1,000 participants using a single AI app would exceed those limits ([Limits for a Shared Network](../INFRASTRUCTURE-MIGRATION-CANON.en.md#limits-for-a-shared-network)). Requests over the limit receive 429 with `Retry-After`. Authorization server endpoints return `{ error: "temporarily_unavailable" }`.

## AI App Connection Checks (2026-12-07)

- **What we verified.** In a disposable app, we used the official SDK client to test each of the three documents above (two loopback addresses for Claude Code) and Claude dynamic registration through discovery → registration → approval on the connection screen → token issuance → `initialize` → `tools/list` (7 tools at the time) → tool calls. In Claude, `join_course` succeeded after a 403 and renewed approval. ChatGPT received `_meta["mcp/www_authenticate"]` in a 200 response. After revocation, the same token received 401 and a refresh returned `invalid_grant`. For suspended members, token requests received 401, refreshes returned `invalid_grant`, and new approvals were denied.

## Testing with Real AI App Accounts

- On 2026-12-07, we tested the participant tools in Claude on an iPhone using a real account. Of 11 checks, 10 passed. The remaining 1 hit the rule that a personal course must include at least 3 places (coordinator's summary).
- In a retest the same day, creating a personal course, opening its link, and seeing it appear under `내 코스` (My Courses) in My Record all passed.
- In a follow-up check on an iPhone on 2026-12-07, My Record displayed AI connection permissions as a comma-separated list, making it unclear whether participation was allowed. We put each permission on its own line and removed `참가` (Participate) from the read permission label.
- In a Claude test on an iPhone on 2026-12-07, granting personal course permission after participation permission removed the participation permission. We changed reauthorization to add new permissions to the existing ones.
- On 2026-12-07, opening the connection URL in Safari on an iPhone returned a 405 with an empty body, which Safari saved as a 0KB `mcp` file. We changed the URL to redirect browsers to the guide page.
