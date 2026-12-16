# Using participant and operator AI to receive and create quests: Case studies and implementation plan

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../research/USER-LLM-QUEST-REVIEW.md)

[Record](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-02·LQ-07](../PRD.en.md#first-trial-scope) · [Participant AI research](../USER-LLM-CANON.en.md) · [Quest generation proposal](QUEST-GENERATION-REVIEW.en.md) · [Quest issuance](../QUEST-SYSTEM-CANON.en.md) · [Course policy](../QUEST-COURSE-CANON.en.md#course-policy) · [LLM key management](../LLM-SECRET-CANON.en.md) · [Operator CMS](../OPERATOR-SECURITY-CANON.en.md)

When participants and operators connect their AI hosts (apps such as ChatGPT or Claude) to LocationQuest MCP, the AI builds combinations using only the public locations, courses, and rule values returned by server tools. The server recalculates each proposal using the canonical rules and saves only those that pass as participation records or drafts. Accepting a mission starts its timer. As today, mission acceptance, photo submission, and publishing are available only in the game and operator interfaces. Model usage is charged to each user's AI host plan or API key. The LocationQuest server makes no LLM calls. This gives an answer to decision 5 in the [quest generation proposal](QUEST-GENERATION-REVIEW.en.md#10-decisions-for-the-user), which covers whether to use an LLM, which provider to use, and what monthly call cap to set: "No server-side LLM. Cap MCP tool calls only."

This document is a proposal. At the coordinator's direction on 2026-12-06, the wording in [Section 7](#7-proposed-prd-and-canonical-spec-wording) was added to PRD LQ-02·LQ-07 and the [participant AI canonical spec](../USER-LLM-CANON.en.md#scopes-and-tools). Item 1 in [Section 8](#8-user-decisions) has been decided. Items 2~4 await the user's decision. Product tasks P1~P4 in [Section 9](#9-development-plan-by-team) are complete except for displaying personal courses (Phase 4). P5, which covers the phone workflow from AI chat through mission acceptance, will follow once the test with a real AI app (Phase 6) is decided.

## 1. Starting point

**Proposed architecture.** Connect the user's AI to the app through MCP. The AI guides creation and design through conversation, and the app server validates and applies the result. Users can still do the same work manually without AI. LocationQuest will use this approach for participants receiving quests and operators creating courses and quests.

**What already exists.** Read-only MCP has been implemented and verified (2026-12-04). [Participant AI canonical spec](../USER-LLM-CANON.en.md#read-only-mcp-experiment) · [Full audit follow-up record](../AUDIT-FOLLOWUP.en.md#protected-mcp-test)

| Item | What was verified |
| --- | --- |
| Tools | A single tool, `get_current_quest_brief`. It returns only the public instructions and photo locations for the connected user's active mission. It accepts no user ID, photo, location, or authentication data as arguments. |
| Permissions | A single scope, `quest:read`. Tokens that include read access and any other permission receive 403. Only connections whose issuer and external user identifier are registered in the participant DB are accepted. |
| Rejection tests | The tests confirmed rejection of the same identifier from a different issuer, an unlinked internal UUID, a valid token after connection deletion, expired or revoked tokens, reused authorization codes, and incorrect audiences or scopes. After switching the login connection, the system also blocked the old cookie and duplicate authorization responses. [Tasks 104~106](../AUDIT-BACKLOG.en.md) · [A0975~A0979](../AUDIT-EXPANSION.en.md) |
| Real host | Codex CLI, signed in with a ChatGPT account, read a synthetic mission once without a model API key. 0 writes to the game DB before and after the call. 38,185 input tokens (32,768 cached), 162 output tokens. Billing records were not checked. |
| Limits and outages | 20 calls per minute per account (per process). When the authorization server stopped, MCP returned 503 and the game interface continued to work. |
| Remaining work | A production authorization server, a public HTTPS MCP URL, and verification of authorization, revocation, and billing in a browser-based AI host. |

**Quest generation proposal.** A rule engine matches a table of location features with action patterns to produce mission candidates. If an LLM is used, its role is limited to varying the wording and interpreting operator requests. 6 user decisions remain. [Proposal](QUEST-GENERATION-REVIEW.en.md)

This proposal keeps the existing implementation as Phase 1 and expands it in this order: **read-only access → participants receive quests → operators create courses and quests**.

## 2. Comparable examples

On 2026-12-05, only public documentation was reviewed. No accounts were created and no sign-ins were performed. The dates are those shown in the documents.

| Example | Delegated authorization | Validation of AI proposals | Who pays | Abuse and hallucination prevention |
| --- | --- | --- | --- | --- |
| [MCP authorization specification](https://modelcontextprotocol.io/specification/latest/basic/authorization)(2026-07-28 version) | OAuth 2.1 and PKCE. The server advertises its authorization server through protected resource metadata (RFC 9728), and the client specifies the target server with `resource`. Client ID Metadata Document is recommended for client registration, with dynamic registration retained for backward compatibility. Start with the minimum scope. When an operation needs more access, return 403 `insufficient_scope` and the required `scope` so access can be expanded incrementally. | Outside the scope of the specification. The server checks the token and permissions on each request. | — | The server accepts only tokens issued for itself and must neither accept nor pass through other tokens. The [security best practices](https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices) call for granular scopes and prohibit scopes such as `*` and `all`. |
| [MCP tools specification](https://modelcontextprotocol.io/specification/latest/server/tools)(2026-07-28 version) | The tool list may vary with the permissions on the request. The server can show only tools allowed by the granted scopes. | The server must validate all inputs, enforce access controls, and sanitize results (MUST). Return input errors and business rule violations as tool execution errors with `isError: true` so the model can correct the request and retry. For values carried across calls, such as a cart ID, recheck permissions on every call and set an expiration. | — | The server must enforce rate limits (MUST). A person should be able to decline tool calls (SHOULD), and clients should treat tool annotations from untrusted servers as untrusted. |
| [MCP sampling](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling) | The server asks the client's model to generate a response, giving the server access to an LLM without a server-side key. | The guidance recommends letting a person review and decline both the request and the response. | Client-side model | Deprecated in the 2026-07-28 version (SEP-2577). New implementations are advised to call the LLM provider's API directly. |
| [MCP elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation)(2025-11-25 version) | The server asks the user directly for structured input. Passwords, keys, and payment information are collected in the browser through URL mode, outside the form. | Responses can be validated against a JSON schema. | — | Show the destination domain and obtain consent before redirecting. |
| [ChatGPT apps and Apps SDK](https://openai.com/index/introducing-apps-in-chatgpt/)(announced 2025-10-06, MCP-based) | ChatGPT uses the PKCE authorization code flow, prefers CIMD, and also supports dynamic registration. Declare the scopes required by each tool so they appear on the consent screen. The server checks the token's intended audience (`aud`/`resource`), signature, issuer, and expiration. [Authentication](https://developers.openai.com/apps-sdk/build/auth) | The guidance says to treat all tool inputs as untrusted and validate permissions and parameters on the server. Set `readOnlyHint`, `destructiveHint`, and `openWorldHint` accurately, and request confirmation for writes with significant consequences. [MCP server](https://developers.openai.com/apps-sdk/build/mcp-server) | The docs do not cover model usage charges. They recommend rate limits for expensive operations. | A developer reported that review rejected a submission when its annotations did not match its behavior (a [community post](https://community.openai.com/t/clarification-needed-on-rejection-feedback-tool-annotations-and-developer-name-mismatch/1379402), outside the official docs). |
| [Use your plan with Sign in with ChatGPT](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)(help article, updated a few days before 2026-12-05) | Signing in and authorizing use of the plan are separate permissions. Users can disconnect the app in settings. | — | Requests from Go, Plus, Pro, and Business users count toward their existing plan limits. Apps can charge their own fees separately. | Users set a weekly cap per app. Requests stop at the cap without falling back to another paid route. Disconnecting an app leaves prior usage on the plan. |
| [Claude custom connectors](https://claude.com/docs/connectors/custom/remote-mcp) | Add a connector by entering a remote MCP URL. Available from Free (1 connector) through Enterprise. For OAuth, CIMD is recommended, with support for dynamic registration and custom clients. Connections originate from Anthropic infrastructure on port 443. | Users see tool approval prompts and can block individual tools. | Users access connectors in Claude conversations under their own plans. The docs list no connector fee. | Manually added connectors are marked as unverified services. The guidance advises users to review the requested scopes and watch for prompt injection. |
| [AllTrails in ChatGPT](https://www.alltrails.com/press/introducing-alltrails-in-chatgpt)(2025-11-20) | Invoke it by saying "AllTrails" in a ChatGPT conversation. Available on Free, Go, Plus, and Pro. | The AI searches a catalog of more than 500,000 verified trails and shows details, photos, and ratings. Users are directed to the AllTrails app for exploration and navigation. | — | Reporting covered the rescue of a hiker who followed an AI-generated route as given, along with concerns from experts ([InsideHook, 2025-06-20](https://www.insidehook.com/?p=952084)). |
| [Roblox Studio MCP](https://create.roblox.com/docs/studio/mcp) · [External model announcement](https://devforum.roblox.com/t/studio-mcp-server-updates-and-external-llm-support-for-assistant/4415631)(2026-02-21, updated on the 25th) | Studio acts as a local MCP server and connects to clients such as Claude Code and Cursor. Assistant uses external models through Anthropic, OpenAI, or Gemini API keys supplied by the user. | `save_place` only saves the place. A person publishes it. | The user who supplies the key (the announcement gives no billing terms) | The guidance says to connect only clients you trust. |
| [Halberd narrative planner](https://cs.uky.edu/~sgware/reading/papers/senanayake2026narrative.pdf)(AIIDE 2026) | — | A symbolic planner enforces the world's rules. The LLM chooses which actions are plausible within those rules. The rule model prevents the LLM from inventing objects or actions that do not exist. | — | Compared with the planner alone, Halberd explored fewer nodes but took longer. In human evaluations, fewer actions were rated as making sense, and there was no significant difference in overall preference. |

Principles to adopt from these examples:

- **Use standard MCP OAuth for authorization.** Scope permissions by operation and expand them as needed. Do not accept model keys or AI account tokens (as specified in the current canonical spec).
- **The AI selects from lists the server provides.** Even if the AI sends invented names or numbers, the server accepts only IDs and recalculates the result (AllTrails, Halberd).
- **People perform hard-to-reverse actions in the app interface.** Keep timer-starting mission acceptance and publishing out of MCP tools (as in Roblox's separation of saving and publishing).
- **Write tools need accurate annotations and confirmation.** Annotations help hosts display confirmation prompts. The server still validates requests (Apps SDK).
- **Skip sampling.** It is deprecated, and this plan needs no server-initiated model calls.
- **Users pay for model usage.** LocationQuest covers server operations and authorization. The server caps only tool calls.

## 3. Participants: Get quests with your own AI

When a participant tells their AI host, "I have 1 hour near Gyeongan-dong today and want to walk by the river," the AI reads course details and constraints through MCP and suggests a plan. The server checks the plan against its rules and returns a game URL. Participants accept missions in the game.

1. The participant adds the LocationQuest MCP URL to their AI host and grants read access (`quest:read`) on the LocationQuest sign-in screen.
2. The AI uses `find_courses` to find public courses that match the region, time, and theme, then suggests two or three. It reports the place count, distance, estimated time, and difficulty as returned by the server.
3. Once the participant picks a course, the AI uses `check_plan` to have the server recalculate the remaining places and estimated time. This makes no writes.
4. If the participant hasn't joined the course yet, the AI uses `join_course` to join it. This tool requires the `quest:join` permission, so the first attempt returns a 403 and prompts the participant to grant that permission. It issues no missions.
5. The participant opens the game URL returned by the AI and sees the mission offer on the course screen. When the participant taps `미션 수락` (Accept Mission) near the place, the server sets the start time and deadline.
6. While the mission is active, the participant can use the existing `get_current_quest_brief` tool to read the instructions again.

**Why mission acceptance stays in the game.** The game uses the phone browser's location to check whether the participant can arrive within the time limit. The AI host has no access to the phone's location. Sending coordinates to the AI chat would bypass the [location privacy canonical spec](../PRIVACY-CANON.en.md)'s rule that "coordinates are never stored" and the consent step before the camera is first used. MCP therefore takes only a region name and leaves the timer untouched.

| Tool | Read or write | Input | Returns |
| --- | --- | --- | --- |
| `get_current_quest_brief` | Read (existing) | None | Active mission's place, instructions, and photo spot |
| `find_courses` | Read | Region name (9 neighborhoods or a dong name), maximum minutes, difficulty, whether there is no time limit, theme (waterfront, park, bridge, cultural heritage, library) | Up to 10 courses open to anyone, with ID, name, place count, distance, estimated time, difficulty, place count by theme, and whether the participant has joined or completed each course |
| `get_course` | Read | Course ID | The fields above, the places the participant has found and the number remaining, the place name for the next available mission (also visible in the game before acceptance), and the game URL |
| `check_plan` | Read (calculation only) | Course ID, maximum minutes | Pass or fail, remaining walking time and estimated time calculated by the server, each mission's time limit, and reasons for failure |
| `join_course` | Write `quest:join` | Course ID | Join result (the same request returns the same response) and game URL |
| `create_personal_course` | Write `course:personal` (phase 4, after a decision) | Plan signature returned by `check_plan` | Course ID and game URL visible only to the participant. The plan signature is valid for 30 minutes and tied to the account. |

The server withholds place names for courses the participant hasn't joined. The course overview also omits these names, so the game and the AI show the same information.

## 4. Operators: Draft courses and quests with your own AI

When an editor connects their AI host to the operator MCP and asks for "a 40-minute riverside course that focuses on bridges around sunset," the AI reads place features and action templates and assembles a mission specification. The server runs the same checks and preview as the CMS and saves the specification as a draft only if it passes. Publishing is available only in the CMS.

1. The editor adds the operator MCP URL (`/mcp/operator`, separate from the participant MCP) and grants the `cms:draft` scope. On every request, the server checks that the account currently has the quest editor role.
2. The AI reads the candidates using `list_places`, `list_place_features`, and `list_action_templates`.
3. The AI orders the places, templates, and target features and sends them to `preview_draft`. The server generates the mission text from the templates, calculates walking times and time limits, and returns a preview and hash. This makes no writes.
4. The AI uses `save_draft` to save the specification that passed validation. The server records `assist-mcp` as the source along with the connected client's name. It returns the CMS draft URL.
5. The editor reviews the preview hash, the features used, and their verification status on the CMS draft screen. The publisher follows the existing step-up authentication procedure to publish.

The operator CMS accepts operator requests for only 30 minutes after step-up authentication with an authenticator app code. MCP tokens cannot carry proof of that verification. MCP access therefore ends at saving drafts. It provides no tools to publish, stop mission issuance, review photos, or change permissions. [Operator CMS](../OPERATOR-SECURITY-CANON.en.md)

| Tool | Read or write | Input | Returns |
| --- | --- | --- | --- |
| `list_places` | Read | Region, place type | Public place IDs, names, types, and counts of verified features |
| `list_place_features` | Read | List of place IDs | Feature type, value, source (source name, original record number, SHA-256 prefix), and verification status |
| `list_action_templates` | Read | None | Template version, required features, text pattern, evaluation method, and difficulty |
| `preview_draft` | Read (calculation only) | Region, ordered list of [place ID, template ID, feature ID] entries | Server-generated text, walking times, time limits, reasons for failure, and preview hash |
| `save_draft` | Write `cms:draft` | Specification and preview hash | Draft ID and CMS URL. This does not publish the draft. |

The CMS [draft creation and editing screen](../../src/features/manage-quests/ui/DraftEditor.tsx) and MCP produce the same mission specification and use the same validator and preview. Creating drafts manually without AI remains the default. [Design proposal, section 7](QUEST-GENERATION-REVIEW.en.md#7-supporting-both-manual-and-llm-assisted-design)

## 5. Server validation and incorrect responses

**Required checks.** Participant and operator tools use the same validator.

1. **Real places only.** The server accepts places, entrances, and mission definitions only by ID. It requires public place versions, reviewed entrances, and mission definitions that can be issued. It does not look up places by name.
2. **Verified features only.** Themes and targets use only values marked `확인` (Verified) in the place features table. Until that table exists, themes use only place types. [Design proposal, section 5](QUEST-GENERATION-REVIEW.en.md#5-rule-based-generation)
3. **The server calculates distance and time.** On roads, it uses the walking route at 63m per minute. For each time limit, it adds 5 minutes to the walk from the previous place, rounds up to the next whole minute, and applies a minimum of 10 minutes. It counts 500m for the first place. The time estimate adds 2 minutes per place to the walking time and uses 5-minute increments. Difficulty thresholds are 45 minutes and 90 minutes. Only designated mountain trail courses can have no time limit. The server ignores numbers supplied by the AI. [Course policy](../QUEST-COURSE-CANON.en.md#course-policy)
4. **Course rules.** Courses stay within Gwangju (Gyeonggi-do) and exclude facilities such as schools and daycare centers. Transit stops can make up at most half of the places, and each place can appear only once. Participation history for the same program blocks duplicates, and the server never reissues failed missions.
5. **Permissions and ownership.** On every request, the server checks the token's issuer, audience, expiration, and scope, along with the registered external account link. Tools do not accept another participant's ID as an argument. Operator tools also check the account's current role.
6. **Call limits (proposed values).** The server counts read calls per account across all server instances and allows 20 per minute (the current limit). `check_plan` and `preview_draft` are limited to 60 calls per hour. `join_course` shares the mission acceptance limit of 200 calls per hour. Each account can create 3 personal courses per day.
7. **Mission text.** The server generates the mission text shown in the game from approved templates. It does not store the AI's chat text.

**When the AI sends incorrect or made-up answers.**

| Case | Server behavior |
| --- | --- |
| The AI sends an unknown place, course, or feature ID, or sends only a name | The server returns a tool execution error (`isError: true`) with `UNKNOWN_PLACE`, `UNKNOWN_COURSE`, or `UNVERIFIED_FEATURE` and the rejected value. It makes no writes. It avoids substituting a similar name because that could send the participant to a different place. |
| The IDs are valid, but the request breaks a rule | The server returns `RULE_FAILED`, a reason code, and the values it calculated (for example, 74 minutes estimated, 60 minutes requested). The AI can retry with a different combination. |
| The AI makes up facts in chat (a facility that doesn't exist or an incorrect time) | The made-up facts never reach the server. The game and CMS show only the places, text, and distances stored by the server. Participants use the game screen to decide whether to accept. |
| The AI repeats requests that receive the same rejection | The calls hit the rate limit. The server counts rejections by type in the operator dashboard the same way it counts errors in the field. It does not store user text. |
| The AI treats text in tool results as instructions (prompt injection) | Tool results contain only names, numbers, and codes from public data, and their length is capped. Writes require server validation and permission checks, so text in tool results cannot grant permissions. |

## 6. Costs

| Item | Who pays | Basis |
| --- | --- | --- |
| Model usage for conversations and tool selection | The participant’s or operator’s AI host plan or API key | LocationQuest does not collect model API keys. The host reported usage in the Codex test. |
| Running the MCP server and reading from the DB | LocationQuest (Vercel and Neon) | Public course reads share the 30-minute cache used for visitor lookups. |
| Authorization server | LocationQuest | The cost depends on whether LocationQuest builds it using the existing account DB or uses an external authentication service (Section 8). |
| Server-side LLM | None | The server does not use sampling or call a model. |
| Operator’s AI plan | The company or the operator | Section 8 |

Another option is to let participants use their own plan within the LocationQuest interface (using their plan through Sign in with ChatGPT). This option requires the server to call a model, so the plan excludes it.

## 7. Proposed PRD and canonical spec wording

On 2026-12-06, the coordinator decided item 1 in Section 8 (build the authorization server using the account DB). The wording below reflects that decision. At the coordinator’s direction, it was added to PRD LQ-02 and LQ-07 and the [participant AI canonical spec](../USER-LLM-CANON.en.md#scopes-and-tools) that day. The update also specified the scope combinations that participant MCP accepts (`quest:read` alone or `quest:read quest:join`) and the 30-minute additional authentication window for operator MCP approval. Personal courses (Stage 4) and tests with actual AI apps (Stage 6) are pending user decisions.

**PRD LQ-02.** Replace the text from `Test participant AI with the local read-only MCP server.` through `Enable connections after verifying protected resource discovery, the authorization server and revocation, and the scope of read responses in the release candidate.` with the text below. Keep the surrounding sentences (`Proposal, issuance, and review do not call external LLMs.`, `Do not send task or account information to external AI without separate approval.`) as they are.

> Participants can connect their own AI app to LocationQuest MCP to read courses open to everyone and view their own progress. They can also join courses the server has checked against course policy. Participants approve read and join access separately. The authorization server uses the LocationQuest account DB. Participants accept missions and submit photos in the game interface. The server disregards place names, distances, and times supplied by the AI and recalculates them using public data and course policy. It returns the same place count, distance, estimated time, and difficulty as the course card. LocationQuest does not collect model API keys, and the server does not call an LLM. In My Record, participants can see their connected AI apps and granted permissions and disconnect the apps. Enable connections after verifying protected resource discovery, consent, PKCE, and revocation on the authorization server, and the scope of responses in the release candidate. The feature that lets participant AI create private courses is pending a user decision.

**Text to add to PRD LQ-07.** Add it after the operator AI plan payment decision (Section 8, item 4).

> Editors can use their own AI apps to create course drafts through operator MCP. Drafts go through the same checks and preview as in the CMS. Publishing, suspending issuance, reviewing photos, and changing permissions can only be done in the CMS after additional authentication.

**Section to add to the [participant AI canonical spec](../USER-LLM-CANON.en.md).** Include it in the same change when the server team implements Stages 2 and 3.

| Section | Content |
| --- | --- |
| Tools | The five tools in the Section 3 table, excluding `create_personal_course`. Inputs and return values match the table. The [course facts module](../../src/entities/quest/course-facts.ts) computes the place count, distance, estimated time, difficulty, theme, and game URL. |
| Permissions | `quest:read` (four read tools) and `quest:join` (`join_course`). If a scope is missing, return 403 `insufficient_scope` with the required scope so the AI app can request additional approval. Add `course:personal` once Stage 4 is decided. |
| Invalid requests | See the table in Section 5. Return `UNKNOWN_COURSE`, `UNKNOWN_PLACE`, `UNVERIFIED_FEATURE`, and `RULE_FAILED` as tool execution errors (`isError: true`) and perform no writes. |
| Rate limits | Count read tool calls across server instances against a per-account limit of 20 calls per minute. `check_plan` has a limit of 60 calls per hour. `join_course` shares the mission acceptance limit of 200 calls per hour. |
| Why mission acceptance happens in the game | See the paragraph in Section 3. Use the phone’s location to check whether the participant can reach the destination within the time limit. Keep coordinates out of the AI conversation. |

Add `Course joins through an AI connection use the same join function. The game issues missions when participants accept them. The server does not use an LLM.` to [quest issuance](../QUEST-SYSTEM-CANON.en.md#3-copy-generation-storage-and-scope-of-llm-use). When Stage 5 is decided, add `Operator MCP uses cms:draft to save drafts and records assist-mcp as the source along with the client name.` to the [operator CMS](../OPERATOR-SECURITY-CANON.en.md). [LLM key management](../LLM-SECRET-CANON.en.md) requires no changes.

## 8. User decisions

1. **Authorization server.** Decided (2026-12-06, coordinator). Build it using the existing account DB. No external signup or fees apply. The server team will build it.
2. **AI host and account to test (pending user decision).** Claude supports testing by adding a connector via its URL. Listing the app in the ChatGPT app directory requires developer verification and review. Either option requires a test account and MCP and authorization URLs accessible outside Vercel’s deployment protection.
3. **Personal courses (Stage 4, pending user decision).** Decide whether participant AI can select places and create courses for individual participants. If enabled, decide whether these courses count toward rankings and neighborhood stamps.
4. **Operator AI plan costs (pending user decision).** Decide whether the company pays for operators’ AI host plans.

## 9. Development plan by team

Stages and verification

| Stage | Scope | Files and canonical specs affected | Verification |
| --- | --- | --- | --- |
| 1 Finish read-only MCP | Connect the current implementation to the production authorization server and use the DB to share rate limit counts | `src/features/quest-mcp/server/*`, `src/app/mcp/route.ts`, `src/app/.well-known/oauth-protected-resource/mcp/route.ts`, `scripts/check-mcp-deployment.mjs` · [Participant AI](../USER-LLM-CANON.en.md) | Run the existing [MCP check](../../verification/check_mcp_lab.py) and release candidate checks. Verify that calls from two instances count toward the same limit. |
| 2 Participant reads | `find_courses`, `get_course`, `check_plan` | New read repository (`src/entities/quest/server/`), course facts module, tool registration · Participant AI | Connect the official SDK’s Node MCP client over loopback. Use synthetic tokens and a disposable DB (17 courses) to verify that results match course cards, fabricated IDs are rejected, and there are 0 writes. |
| 3 Course joins | `join_course`, `quest:join`, 403 scope escalation | Reuse the join API function · Participant AI, PRD LQ-02 | Verify that the same course and proposal appear in the game after joining through MCP. Test repeated requests, verify that there are 0 issuance rows, and check that revoked tokens are rejected. |
| 4 Personal courses (pending user decision) | Private courses built by the rule-based course builder | Course builder and private program · Course policy, quest issuance | Test 100 synthetic plans, including fabricated IDs, plans that exceed the time limit, and plans with too many stops. Verify that only plans that meet the rules produce courses and that time limits match the formula. |
| 5 Operator authoring | 5 operator tools, `cms:draft` | Reuse `src/features/manage-quests/server/{drafts,input,publication}.ts` · Operator CMS, PRD LQ-07 | Verify that an MCP-saved draft and the same spec entered through the form produce the same preview hash, that there is no publishing tool, and that tokens without the editor role are rejected. |
| 6 Actual hosts | Claude connector, ChatGPT developer mode | Deployment settings · Participant AI | Verify approval, revocation, and billing in the host and record host charges separately from server costs. |

**server**

- S1. Once the authorization server is decided (Section 8, item 1), verify PKCE S256, CIMD or dynamic registration, `resource` target validation, and revocation in the release candidate checks. Define separate `quest:read`, `quest:join`, `course:personal`, and `cms:draft` scopes. If a scope is missing, return 403 `insufficient_scope` and the required scope.
- S2. Track MCP rate limits in the DB by account and tool. Replace the current in-process limit of 20 calls per minute.
- S3. Add 3 participant read tools and `check_plan`. Use the same walking-distance grid and time-limit formula as course registration. Omit coordinates and account IDs from tool results.
- S4. `join_course` calls the existing join API function directly and does not issue missions. Set `readOnlyHint: false` and `idempotentHint: true` on the tool.
- S5. Put operator MCP at `/mcp/operator` and check the current role on every request. `save_draft` uses the existing draft save function.
- S6. Test over loopback with the Node MCP client, synthetic tokens, and a disposable DB. Verify that the server rejects fabricated IDs and rule violations, read tools perform 0 writes, rate limits and revocation work, and tokens and authorization codes stay private.

**cms**

- C1. Create the place feature and behavior pattern tables ([proposal, Section 5](QUEST-GENERATION-REVIEW.en.md#5-rule-based-generation)). The operator tools use this data.
- C2. Build a shared mission spec validator for the CMS form and `preview_draft`. Record the source as `manual`, `rule`, or `assist-mcp`.
- C3. Build a course builder that uses region, time budget, difficulty, theme, and stop ratios. Operator drafts and Stage 4 personal courses share it.
- C4. In the CMS draft view, show the source, client name, features used, and verification status for drafts created through MCP.

**product**

- P1. Refined Section 7 and added it to PRD LQ-02 and LQ-07 and the participant AI canonical spec (2026-12-06, at the coordinator’s direction).
- P2. Moved the course fact calculations (place count, distance, estimated time, difficulty, and theme) into the [course facts module](../../src/entities/quest/course-facts.ts) shared by the UI and MCP tools (2026-12-06).
- P3. Added the `AI 연결` (AI Connections) section to My Record so participants can view connected apps and granted permissions and disconnect apps. Also added the `/account/connect` screen to complete approval (2026-12-06). [Connection screen and My Record](../USER-LLM-CANON.en.md#connection-screen-and-my-records)
- P4. Verified that opening the game URL returned by MCP takes participants to the course screen and shows the mission proposal immediately (2026-12-06). Added `로그인하고 이어 하기` (Sign in to continue) for browsers without a game session. When Stage 4 starts, add a personal course indicator that also shows whether the course is excluded from rankings.
- P5. Test the flow on a phone from the AI conversation → the game URL → mission acceptance near the photo location, and add a check to the [phone checklist](../FIELD-CHECK-GUIDE.en.md).

**graphics**

- No work is needed at this stage. If personal courses need map images, use the product team’s course map generator ([build_boards.mjs](../../db/places/build_boards.mjs)).

## Sources

All sources were read on 2026-12-05.

- Model Context Protocol. [Authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization) (2026-07-28 version) · [Tools](https://modelcontextprotocol.io/specification/latest/server/tools) (2026-07-28 version) · [Security Best Practices](https://modelcontextprotocol.io/specification/2025-11-25/basic/security_best_practices) · [Sampling](https://modelcontextprotocol.io/specification/2026-07-28/client/sampling) · [Elicitation](https://modelcontextprotocol.io/specification/2025-11-25/client/elicitation).
- OpenAI. [Introducing apps in ChatGPT and the new Apps SDK](https://openai.com/index/introducing-apps-in-chatgpt/) (2025-10-06) · [Apps SDK: Build an MCP server](https://developers.openai.com/apps-sdk/build/mcp-server) · [Apps SDK: Authentication](https://developers.openai.com/apps-sdk/build/auth) · [Using your ChatGPT plan in other apps and sites](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites).
- OpenAI Developer Community. [Clarification needed on rejection feedback — tool annotations](https://community.openai.com/t/clarification-needed-on-rejection-feedback-tool-annotations-and-developer-name-mismatch/1379402). Report from an individual developer.
- Anthropic. [Add a connector that isn't in the directory](https://claude.com/docs/connectors/custom/remote-mcp).
- AllTrails. [Introducing AllTrails in ChatGPT](https://www.alltrails.com/press/introducing-alltrails-in-chatgpt) (2025-11-20). InsideHook. [Experts Raise Concerns Over AI-Generated Hiking Routes](https://www.insidehook.com/?p=952084) (2025-06-20).
- Roblox. [Connect to the Roblox Studio MCP server](https://create.roblox.com/docs/studio/mcp) · [Studio MCP Server Updates and External LLM Support for Assistant](https://devforum.roblox.com/t/studio-mcp-server-updates-and-external-llm-support-for-assistant/4415631) (2026-02-21, updated 2026-02-25).
- Senanayake, Ware, Birchmeier. [Narrative Planning Using LLMs as a Model of Action Believability](https://cs.uky.edu/~sgware/reading/papers/senanayake2026narrative.pdf). AIIDE 2026.
