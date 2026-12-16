# Candidate CMS and Source Data Pipeline Assessment

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../research/CANDIDATE-CMS-PIPELINE-REVIEW.md)

[Record](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-07](../PRD.en.md#first-trial-scope) · [Applicable canonical spec for the operations CMS](../OPERATOR-SECURITY-CANON.en.md) · [Applicable canonical spec for the source data pipeline](../SOURCE-PIPELINE-CANON.en.md) · [Previous comparison](OPERATOR-CMS-REVIEW.en.md)

Candidate runs a pipeline that stores official source documents as immutable versions, groups them by rule, and puts LLM drafts through deterministic checks that can block publication. The code that enforced admin roles was reverted on 2026-10-14, so all admin accounts now have the same permissions. LocationQuest will adopt source data versioning, hashes, usage records, and fail-closed rules, and will keep its current DB functions for accounts and permissions. Per the user's 2026-12-06 instruction, LocationQuest uses only a username and password for login, as Candidate does.

## Review Scope

On 2026-12-05, the Candidate repositories were accessed in read-only mode. `.env`, `account.md`, `private/`, `.runtime/`, candidate and voter photos, and original complaint text were left unopened. The paths below are relative to each repository's root.

| Repository | Version | What was reviewed |
| --- | --- | --- |
| Hub `ProjectMidElection_Candidate_PR` | `111e64c` (develop) | `AGENTS.md`, `INDEX.md`, `HANDOVER-FIRST-FUNCTIONAL-CHANGE.md`, the role record in `PROGRESS.md`, `docs/canon/v2-editorial-publishing-pipeline.md`(`c0ff438`), `docs/canon/admin-mobile-shell.md`, `docs/research/수집대상제어_출시검증_2026-10-14.md`, `contracts/*.json`, `apps/infrastructure-atlas/README.md`, and the directory listing for `handovers/` |
| Web `ProjectMidElection_Candidate_PR_Web` | `76fe738` (develop, 2026-11-30) | `docs/service-map.md`, `docs/admin-roles-release.md`, `docs/chatbot.md`, `docs/chatbot-hallucination-defense.md`, `docs/ingest-device-auth.md`, `drizzle/0052_admin_roles.sql`, `drizzle/0055_restore_original_product_triggers.sql`, `src/shared/auth/*`, `src/shared/db/schema.ts`, `src/shared/db/admins.repo.ts`, `src/shared/db/mutations.ts`, `src/app/api/admin/login/route.ts`, `src/app/admin/(dash)/settings/actions.ts`, `scripts/seed-admin.mjs`, `src/shared/content-v2/council-*.ts`, `src/shared/db/council-deep-collector.ts`, `src/shared/content-v2/editorial-*.ts`, `src/shared/db/editorial-ai.ts`, `src/shared/db/editorial-automation-orchestrator.ts` |
| Android `ProjectMidElection_Candidate_PR_Android` | `b3836a5` | Directory structure. The server contract was verified against Web's `docs/ingest-device-auth.md` |

The previous comparison, [OPERATOR-CMS-REVIEW](OPERATOR-CMS-REVIEW.en.md), cited `docs/admin-roles-release.md` and `drizzle/0052_admin_roles.sql` from Web `05c46c7` and stated that "Candidate separates editing, publishing, access management, and superadmin roles, and the server reads the current account's role." A second review of the code found that this description applies only to the design and database. The role checks were added in `97b01a8` (2026-10-14 07:27) and removed in `8e8370a` (12:17 on the same day). Both `05c46c7` (2026-10-18) and the current `76fe738` lack role checks.

## 1. CMS and Superadmin Accounts

### Current Behavior

| Item | Current code behavior | Evidence |
| --- | --- | --- |
| Accounts and roles | Each row in `admins` represents one admin. The schema in the code has no role field, and the comment says "Both are superadmins (same permissions, no role)." The DB still has `role` (default `editor`), `role_version`, `admin_account_audit`, and `manage_admin_account()` from `0052`, but the application code does not use them. | `admins` in Web's `src/shared/db/schema.ts`, `drizzle/0052_admin_roles.sql`, and 0 matches for `grep manage_admin_account src` |
| Permission checks | `requireAdmin()` and server actions only check for a session. The session uses an HS256 JWT cookie (12 hours), and each request calls `findAdminById` to check that the account still exists. Deleting the account blocks access starting with the next request. | `src/shared/auth/guard.ts`, `src/shared/auth/session.ts` |
| Initial superadmin | `node scripts/seed-admin.mjs <아이디> <비밀번호>` inserts an account with `role='superadmin'`. If the username exists, it updates only the password. It leaves no audit record. | `scripts/seed-admin.mjs` |
| Account creation and deletion | Any signed-in admin can create and delete accounts in `/admin/settings`. Admins cannot delete their own account or the last account. The code calls `countAdmins()` to check for the last account, then deletes in a separate statement. It ignores audit failures during creation with `.catch(() => {})`. Deletion uses `auditedWrite`, which writes the audit record after the delete. A comment says the operation is non-atomic because Neon HTTP does not support transactions. | `src/app/admin/(dash)/settings/actions.ts`, `src/shared/db/mutations.ts` |
| Additional authentication | None. Login uses a username and a bcrypt-hashed password. The serverless instance tracks attempts in memory and allows 10 attempts per IP per 15 minutes. | `src/app/api/admin/login/route.ts` |
| Blocking old deployments | Vercel `ssoProtection` applies to all deployment URLs except the user domain, blocking login and admin API access through old deployment URLs. On 2026-10-14, 8 requests across 4 old deployments were recorded as returning 302 redirects. | `docs/admin-roles-release.md` |
| Admin interface | A 248px navigation panel and a mobile `<dialog>` drawer. The menu covers complaints, complaint intake phones, manually written posts, YouTube, source documents and council activity, the home screen, pledge links, public content, search and chatbot, AI drafts, access codes, operations status, reports, change and access records, and settings. The dashboard puts "Today's tasks" above metrics. | Hub `docs/canon/admin-mobile-shell.md`, Web `src/app/admin/(dash)/SidebarNav.tsx` |
| Input controls | Only copy written by people uses free-text input. Statuses, roles, and types use dropdowns, server-side allowlists, and DB enums. Relationships use dropdowns that show human-readable titles. UUIDs, hashes, and versions are read-only or hidden values used for concurrency control. | Hub `docs/canon/v2-editorial-publishing-pipeline.md` §7.1 |
| Complaint intake phone enrollment | An admin creates a one-time code valid for 30 minutes, and the DB stores only its HMAC. Redeeming the code and issuing device credentials happen in a single SQL statement. Disabling a device requires re-entering the password. | Web `docs/ingest-device-auth.md` |

### Content Drafting, Review, Publication, Withdrawal, and Versioning

The reference documents are Hub `docs/canon/v2-editorial-publishing-pipeline.md` (§3, §4, §6, §11) and Web `drizzle/0009_round_james_howlett.sql`.

- Source document status moves through `discovered → needs_review → approved | rejected | archived`. If the source hash changes, the status becomes `changed`. If the document is absent from two consecutive fully successful runs, the status becomes `source_missing`. Source approval and approval for public release are separate.
- Editorial status moves through `draft → editorial_review → approved → published → needs_recheck | archived`. Saving can advance the status only as far as `editorial_review`. Only publishing creates an immutable publication revision.
- Published versions use a JSON snapshot in `renewal_activity_publications` and an active pointer backed by a partial unique index. The public interface reads only the active snapshot. A rollback reactivates a previous revision. A correction creates a new revision.
- When evidence is added or removed, or the source version, image usage rights or hash, or video verification status changes, a DB trigger increments the draft revision and sends the draft back for review in the same transaction (§24). The public snapshot stays active until republication.
- Publication requires primary evidence linked to an immutable version of an approved source, a location in the source for each key claim, sources with neither `changed` nor `source_missing` status, images with usage approval, alt text, and attribution, videos with a verification timestamp, desktop and mobile previews of the exact version, and the publisher and reason (§6).
- Publishing modes are `draft_only`, `review_required`, and `auto_publish`. The default is `review_required`, and the default for source review is `manual_review` (`renewal_editorial_settings`). Production has used automatic approval for official sources (`trusted_official_auto_approve`, §13) since 2026-08-23 and keeps automatic publication (`auto_publish`) as the default per the user's 2026-09-22 decision (§27).

### What Works Well

- Six separate layers span source documents through publication. Human-edited drafts, source documents, and published versions are stored independently so each can change without overwriting the others.
- Publishing creates an immutable revision, and rollback uses the same publishing path. Source changes send the draft back for review while the published version stays live.
- The input rules prevent free-text entry of UUIDs and statuses. LocationQuest's admin interface follows the same approach.
- Complaint intake phones redeem one-time enrollment codes atomically, and Vercel protection blocks access through old deployments.

### Issues

- **The code dropped role checks.** When `8e8370a` reverted 141 paths to their pre-intervention versions, it also removed the role checks. The DB still defaults `role` to `editor`, so it stores new accounts as editors while the code grants them full permissions. The code no longer uses `admin_account_audit`. The same revert removed the per-target pause and resume trigger (`0054`) in `0055`.
- Any admin can create or delete other admins. The last-admin check and the deletion run outside a single transaction, so if two admins delete each other at the same time, both checks can pass (based on reading the code, without running it).
- Account creation ignores audit failures. The initial registration script takes the password as a command-line argument and overwrites the password without an audit entry if the account ID already exists.
- There is no additional authentication, and each instance tracks its own login rate limit.
- `docs/admin-roles-release.md` is marked “historical reference,” but other docs in the same repository and an earlier LocationQuest comparison treated the design as current. The label alone failed to prevent that reading when the canonical spec and the code diverged.

## 2. External Data Collection and Storage

### What We Collect and Where It Comes From

| Data | Source and collection method | Storage | References |
| --- | --- | --- | --- |
| 10 routes on the Gwanak District Council member site (press coverage, gallery, transcripts of remarks, 5-minute remarks, and questions on district affairs, videos of remarks, 5-minute remarks, and questions on district affairs, and bills) | Fetches HTML from the approved routes with `fetch` (`redirect: manual`, 12 seconds, response size limit). A daily cron job starts Vercel Queue, which continues processing in 45-second increments. | Stores the full HTML response in `council_crawl_pages.raw_body` by run and URL, alongside `sha256(raw_body)`. | `APPROVED_MEMBER_ROUTES` in Web `src/shared/content-v2/council-provenance.ts`, `fetchOfficialPage` in `src/shared/db/council-deep-collector.ts`, and `council_crawl_pages` in `schema.ts` |
| Official video metadata | Reads only the start time and MP4 path for member code `10091` from the official JSON that the council video player requests. Does not download video files. | `extracted_data` in the detail version | Hub canonical spec §14.3, §22 |
| Original photos and attachments | Downloads up to 15MB from allowed routes (`/attach/`, member bulletin board downloads, and original meeting minutes). | Records the SHA-256 of the bytes, size, and format, and copies the file to Private Blob at `council-media/<sha256>.<확장자>`. The default `rights_status` is `review_required`. | `fetchOfficialMedia` and `archiveOfficialMedia` in `council-deep-collector.ts`, and `council_media_assets` in `schema.ts` |
| News articles linked from the council site | Fetches the article body, publication date, and photos only for articles listed on the council’s press coverage tab and only from the list of observed publisher hosts (no wildcards). | Same immutable detail versions and Blob storage with hashes | Hub canonical spec §27, Web `src/shared/content-v2/external-press.ts` |
| YouTube | Fetches the title, channel, and playability for approved channel and video IDs (oEmbed, plus status if a Data API key is available). | Timestamp of the check for each video | Hub canonical spec §17 |
| SMS and email about civil complaints | The Android app sends messages to `/api/ingest/sms` using a device token. It validates the entire batch of 1–100 messages before saving and returns the ack list only if the saved count matches. Apps Script sends the Gmail messages. | Stores the original message as `text` and uses `dedupKey` to deduplicate retries. | Web `docs/ingest-device-auth.md` |

### Versions and Hashes

- Each source item has one `council_source_items` record, uniquely identified by type and external ID. New `council_source_versions` records are added only when content changes. Details that change independently of the list are stored in `council_source_detail_versions`. When an item appears in multiple lists, `council_source_occurrences` records the routes for each run.
- There are two hashes. The raw page hash is the SHA-256 of the bytes as received. The version hash is the SHA-256 of the parsed fields serialized as JSON with sorted keys. It excludes values that can change without changing the content, such as the list URL (`fingerprintProvenanceCandidate`). Page styling changes therefore leave the version count unchanged. The original HTML remains available for re-parsing at any time.
- One collection run is a logical run that spans multiple Queue invocations. Only `succeeded/completed` runs count as complete, with all approved routes and derived detail and media jobs finished. Missing-item detection excludes partial runs (§3.1).
- The source usage ledger `renewal_editorial_source_usage` keeps an append-only record of when a source version serves as AI input or publication evidence, or is used to merge items about the same event. Previously used versions are excluded from new article candidates (§14).

### What Works Well

- The system stores the source as received, so it can re-parse the original material when the parser changes. It keeps separate hashes for the raw bytes and the content version.
- Failures stay visible. URLs outside the allowlist, redirects outside the allowlist, invalid formats, and oversized responses are recorded as `policy_error` or `parse_error`. Each attempt is appended to the record for its job (`council_crawl_attempts`).
- File preservation and public use are separate. The system archives photos and publishes them only after a rights review.
- The usage ledger prevents the same source material from generating an article twice.

### Issues

- The production DB stores full HTML responses in rows. More frequent collection and more routes increase both DB size and backup time.
- On 2026-09-02, Vercel Blob hit its usage limit and stopped accepting new photos. The run ended as `partial` (§19.6, §22.5). An outage in one storage service causes the entire collection run to end in partial failure.
- Per-target pause and resume controls have been absent since `0055` removed the trigger.

## 3. Mapping and Parsing Without an LLM

### Process

1. **Route discovery.** The collector reads links on the member’s main page, approves the 10 known routes, and records unfamiliar routes as `unknown_member_route` with `approved: false`. Collection waits for human approval (`discoverMemberRoutes`).
2. **List parsing.** Each route has a parser that uses Cheerio selectors. For example, press coverage uses `a.media_link[data-uid]`. For meeting minutes, the parser keeps rows that contain `/viewer/minutes.do?uid=` and have `관악구의회` in the title. It converts `YYYY.MM.DD` dates to midnight in Korea time and discards invalid calendar dates (`council-parser.ts`, parser version `council-v3.1.1`).
3. **Validation.** A candidate must have a type, external ID, title, official URL, and source location (`validateProvenanceCandidate`). The parser throws an exception if the meeting identifiers in the minutes title and body differ.
4. **Fail closed.** If a list exceeds 20 pages, collection stops with `PAGE_LIMIT_EXCEEDED` before saving partial results. If the count drops to 0 compared with the previous complete run, or drops from 10 or more items to less than half the previous count, the run fails with `COLLECTION_COUNT_ANOMALY` and skips missing-item detection (`detectCollectionAnomaly`, Hub §18.2).
5. **Relevance.** An item counts as direct activity if both the speaker name and member code match, or if the member is the lead sponsor. Committee attendance alone counts as context. A name alone counts as a mention (`classifyCouncilRelevance`).
6. **Event grouping.** Different sessions or committees yield a similarity score of 0. Even within the same session and committee, items from different meetings are kept separate as factual evidence. Photos are attached only under explicit file-photo rules. These rules followed an incident in which material from the `제316회` was merged into an article about the `제315회` (Hub §18).
7. **Article format.** The code chooses between a brief and a standard article before the AI step, based on the length of the official text and the amount of supporting evidence (§19.1).
8. **Human review points.** The source inbox (new, changed, missing, incomplete, and pending rights review), the `새 활동 초안` (New Activity Draft), `근거로 연결` (Link as Evidence), and `무시/병합` (Ignore/Merge) actions on the source detail page, the side-by-side source and draft comparison, the saved source HTML version view (`/admin/renewal-content/sources/[id]/raw/[versionId]`), and photo rights approval.

### What Works Well

- Collection skips unfamiliar routes by default. The allowlist lives in code, and changes require a deployment.
- Sharp drops in result counts and page limit overruns cause the run to fail. Missing-item detection uses only complete results.
- The code and regression checks enforce merge restrictions drawn from an actual incident.
- Gallery records with only photos and a timestamp use a template to generate briefs without an LLM (`buildDeterministicGalleryBrief`, `provider: 'local'`, `model: 'official-gallery-fields'`, since `25eb5c4` on 2026-09-15).

### Issues

- The selector-based parser depends on the council website’s markup. If the markup changes, a count of 0 items signals a failure, and collection stops until the parser is fixed.
- Production uses automatic approval for official sources (`trusted_official_auto_approve`). The code supports human review in the source inbox, but the production configuration skips it.

## 4. Where the LLM is used and how evidence is tracked

### What the LLM does

The LLM runs in two stages. It drafts the article’s headline, subheadline, lead, and body blocks (`draft_generation`), then checks the draft’s facts (`fact_review`). Code handles source collection, versioning, event grouping, article format, video coordinates, pledge candidates, and publication decisions (`editorial-automation-orchestrator.ts`).

### Input

- One immutable **fact packet** (`renewal_editorial_fact_packets`) per event, with links to the source versions. The packet hash identifies identical inputs.
- The system trims only the copy it creates just before the call. It sends each sentence once and truncates only long fields that exceed the character budgets by source type (18,000 characters for primary sources, 10,000 for meeting minutes and video, 8,000 for other sources, and 72,000 overall). It preserves the source IDs and leaves the source wording intact apart from truncation (§15.1). A record for 10 production packets shows a reduction from 141,338 characters to 109,486 (§15.3).
- The system sends only the full transcripts and metadata published by the council. It sends no video, audio, or image files (§8.2).

### Output

- A structured draft returned through a required tool call. It contains the article type and format (fixed by the packet), `paragraph`, `heading`, `quote`, `fact_band`, `policy_bridge`, `official_video`, and `media_gallery` blocks, and a `grounding` entry for each sentence (field, sentence, source version ID, and source excerpt). Sonnet 5.5 uses `tool_choice: auto` (`editorialToolOptions` in `editorial-ai.ts`).

### Validation

1. Align quotation blocks with the original source sentences (`alignEditorialQuotesToSources`).
2. Run 15 deterministic checks (`checkEditorialDraft`) covering source locations for each sentence (`sentence-grounding`), prohibited meta copy, exact text matches and source versions for direct quotes, numbers (reject number-and-unit pairs absent from the evidence string and disallow rounding or conversion), the official video allowlist, pledge links, article type and format, structure, templates, actors, high-risk wording (reject terms such as `참석` (attendance), `참여` (participation), and `이수` (completion) when absent from the source), length and duplication, and clichés.
3. To pass `sentence-grounding`, every sentence to be published must have a `grounding` entry. Its excerpt must appear verbatim in the title, body, or speech excerpts of the corresponding source version, with only whitespace normalized. The check rejects excerpts containing the omission marker `[중간 생략]` (middle omitted) (`editorial-grounding.ts`).
4. If all checks pass, make a separate call to Claude for a final fact review. If that review fails, do not publish.
5. The server discards the AI-provided MP4 and start time in each video block and replaces them with values from the immutable detail version. The publication readiness check verifies them again (§22).
6. On failure, the job stays in `needs_editor` and cron does not rerun it. The system uses the DB to check limits and count usage against them. The limits are 3 attempts and 6 external calls per job, plus a daily generation limit (default 6) (§18.2, §24).

### Evidence tracking

Fact packet → generation record (`renewal_editorial_generations`, with provider, model, prompt version, input hash, raw output, and parsed result) → call record (`renewal_editorial_ai_calls`, with stage, input character count, tokens, latency, and raw response) → check results → working draft revision → published revision → source usage ledger. When a person edits an AI draft, `renewal_editorial_review_feedback` records the changes and their reasons. The chatbot uses separate tables for claims and citations (`knowledge_claims`, `knowledge_citations`). The server checks the citation IDs returned by the model against their current approval status before replacing them with actual URLs. If there are no valid citations, the chatbot uses a fixed guide message (Web `docs/chatbot.md`).

### What works well

- With the LLM disabled, the same workflow still runs through collection → human drafting → approval → publication → rollback (§8, §11).
- Several safeguards help prevent unsupported sentences from reaching publication. They include exact matching of source excerpts for each sentence, checks for numbers and high-risk wording, exact matching of quotations, server-side replacement of video coordinates, and independent review.
- The system retains raw outputs and failure reasons. Among 5 failures in the production record are cases where deterministic checks and fact review blocked unsupported figures such as `11명` (11 people) and `2025년` (the year 2025), and causal claims absent from the source (§14.5).

### Issues

- The per-sentence source location check was added in `1fc75ca` (2026-11-30). Articles published automatically during the preceding three months passed only checks for numbers, quotations, and high-risk words. No record was found of published articles being reassessed with the new check.
- An exact excerpt match establishes only that “the sentence came from somewhere in the source.” Fact review uses a model from the same company to judge whether the sentence and excerpt mean the same thing. The drafting and review models come from the same model family, so they can both miss the same error.
- The number check looks for the same number-and-unit pair anywhere in the source. A number associated with a different subject can pass. The per-sentence check helps catch this.
- Production publishes automatically. There is no human review before publication.
- A single canonical spec (672 lines) mixes contracts with dated operational records. Readers must sift through those records to find the current rules.

## 5. What to apply to LocationQuest

| Candidate approach | Application to LocationQuest | Canonical spec |
| --- | --- | --- |
| Store source byte hashes alongside content versions | The server computes the SHA-256 hash and byte count of each public data file uploaded by an operator, reads its data reference date, and stores only metadata in the DB. The original files stay in the source archive folder on the Mac. A matching hash does not create a new version. | [Source data pipeline](../SOURCE-PIPELINE-CANON.en.md) |
| Require approval before collecting from paths outside the allowlist | The dataset allowlist and column name mappings are in code. The system rejects files outside the allowlist. | Same canonical spec |
| Treat partial results and sharp drops as failures | The system skips saving if a required column is missing or there are 0 rows for Gwangju. It counts exclusions by reason for each row. | Same canonical spec |
| Source inbox and source version view | Provide a source data list, version details, and a candidate review screen. For each candidate location, store and display only its original row. | Same canonical spec |
| Usage ledger | Keep a record from candidate → published location version → course. A published candidate cannot be approved again. | Same canonical spec |
| Template-based news briefs (no LLM) | Generate mission text using only the facility names listed in the data and fixed sentence patterns. | [Course policy](../QUEST-COURSE-CANON.en.md#course-policy) |
| Match each sentence against a source excerpt | Make this a minimum requirement in the canonical spec for any LLM use. The system currently uses no LLM. | Same canonical spec |
| Immutable publication and versioning | Keep the existing rules for location versions, course draft versions, and preview hashes. | [Quest management and versioning](../OPERATOR-SECURITY-CANON.en.md#quest-management-and-versions) |

What to leave out:

- A shared administrator password and equal privileges. LocationQuest gives each operator a separate account, uses role-specific DB functions, and protects the last superadmin account.
- Automatic approval and publication. A person must approve locations derived from source data before they go live.
- Storing source material in the production DB. LocationQuest stores only source metadata and results for individual candidate locations in the DB. Original files and map tiles stay outside it.
