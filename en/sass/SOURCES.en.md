# LocationQuest Sources and Original Text

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../sass/SOURCES.md)

[Record](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md)

## User Follow-up Comments

Original text provided by the user on 2026-12-02.

> Use photos for verification. If someone uses AI to edit a photo or fails to meet the mission requirements, verification fails / there's a time limit too / if the scope gets too big, we can drop a few features. We should first see whether it's feasible and report back with a written plan. / My guess is this client doesn't know what they want to do or what the final deliverable should be / keep separate reference material on development progress and planning decisions for the sass session so it can write a report or proposal later -- see the HeavyMach repo

At the user's direction, repetitions and typos were removed from the preceding remarks. “The client doesn't know what the final deliverable should be yet” is the user's assessment. Do not quote it as a statement from the client. The exact meaning of “user token” and the alternative that was cut off at the end remain unconfirmed. [Requirements summary](../records/CUSTOMER-REQUIREMENTS-20261202.en.md)

In the follow-up instructions, the user asked for server-side quest issuance and duplicate detection, collection of data on local places and products, minimal use of external LLMs, photo location and the allowed radius, text caching, and canonical specs for the database and infrastructure. This summary removes repetitions from the typed instructions. [Quest issuance and photo verification canonical spec](../QUEST-SYSTEM-CANON.en.md)

## Provided Screens and Internal Research

| Material | What it supports |
| --- | --- |
| [Screen-by-screen review](../records/FIELD-QUEST-REVIEW-20261202.en.md) · [Original files and hashes](../../evidence/field-quest-media-20261202.json) | Examples of ChatGPT displaying missions at real locations, maps, and budget estimates. The originals are preserved in Downloads. |
| [Implementation approach comparison](../records/IMPLEMENTATION-OPTIONS-20261202.en.md) · [Subrepository review](../records/PROJECT-REVIEW-20261202.en.md) | Prior experience building and testing 2D, 3D, and web projects. Treat this separately from LocationQuest's implementation record. |
| [Development feasibility plan](../records/FEASIBILITY-PLAN-20261202.en.md) | The proposed prototype scope and rules for photos, time limits, and duplicates. Check the progress documents for actual approval, implementation, on-site reproduction, and prize payouts. |

The plan links to official technical sources. The review used W3C for browser camera access, C2PA for what photo provenance information can prove, and OpenAI for eligibility to use subscription usage through an integration and for API key management. None of the three sources reports results from running LocationQuest.

## Randomized Quests and Infrastructure

The user proposed testing challenge variety with rules and random selection before integrating an LLM, launching first on Vercel and Neon after local validation, and migrating to GCP when needed. Local tests covered concurrent HTTP requests, browser timers, photos and rewards, and database dumps and restores. The canonical spec defines tests for the participant experience, operation on Vercel and Neon, and migration to GCP. [Local test results](../AUDIT-FOLLOWUP.en.md#local-quest-server-verification) [Quest selection criteria](../QUEST-SYSTEM-CANON.en.md#how-to-add-more-quest-types-without-an-llm) · [Infrastructure canonical spec](../INFRASTRUCTURE-MIGRATION-CANON.en.md)

The [quest database load test](../AUDIT-FOLLOWUP.en.md#quest-db-load-test) measured rows written and wait times for the connection pool, SQL, and locks with 1·4·16 concurrent requests on PostgreSQL 16.13. You can cite the 0 additional rows written on identical retries and the before-and-after measurements for issuance, review, and claiming while locks were held. This material does not establish how the UI renders in Safari or what throughput it can sustain at event scale.

## Photo Verification and Platform Selection

The [photo verification review](../research/PHOTO-EVIDENCE-REVIEW-20261203.en.md) records differences in EXIF data across Chrome's synthetic camera, file input, Canvas JPEG output, and Sharp conversion. It links to the product's use of server receipt timestamps, sessions, and manual review, along with further checks to run on physical devices. You can cite the store registration fees from official Apple and Google documentation. Estimate development and on-site review costs using measurements from the product. [Raw test data](../../evidence/photo-evidence-probe-20261203.json)

## HeavyMach Writing References

I read the following files from the local HeavyMach main branch at `1e220c1a14218254ef3b7d7615c2b7e6c7324ebd`.

- `docs/public/publication-inventory.md` links to original text, implementation details, checks, and screens by topic.
- `docs/editorial/web-tauri-sass-handoff-20261102.md` covers the design intent, actual implementation, issues, checks, and deployment status together.
- `docs/developer-background.md` and `docs/document-governance.md` distinguish the user's original wording from the author's interpretation and trace requirements to implementation and checks.

## Zenith and Regional Quests

The [regional data reanalysis](../research/PLACE-DATA-REVIEW.en.md) contains a copy of the original Zenith material and official Geojimap descriptions of its menu, prices, and recent submissions. Zenith compared market positioning and excluded Geojimap from its detailed competitor research. Quest issuance by region and the art production approach are proposals for LocationQuest. [Original and copy hashes](../../evidence/zenith-reference-20261202.json) · [Map production analysis](../research/MAP-RENDERING-REVIEW.en.md)

The [database experiment results](../../evidence/quest-concurrency-probe-20261202.json) document seven conditions checked in a synthetic database. They cannot support a claim that prizes were paid. The [public data observations](../../evidence/place-source-check-20261202.json) record schemas and failed downloads. They cannot support a claim that store and terrain data passed review.

The [Geojimap web app follow-up observations](../research/GEOJIMAP-BROWSER-REVIEW.en.md) provide further evidence that Naver map tiles and the Hobos API operate independently. The web requests did not reveal where the Geojimap server initially gets its place data.

The [Hobos data source follow-up review](../research/HOBOS-DATA-ORIGIN-REVIEW.en.md) connects a developer interview about the initial set of roughly 50 restaurants with the current submission history and the Naver search for candidate places. When describing external systems, distinguish search used to register places from delivery of Hobos data. The review did not verify automated imports from government APIs or database hosting.

## Candidate Collection of Official Data

On 2026-12-02, I read the following code at HEAD `05c46c7` in the local `ProjectMidElection_Candidate_PR/ProjectMidElection_Candidate_PR_Web` repository.

- `src/shared/db/council-collector.ts` maps official Gwanak District Council page URLs to parsers by data type. It limits the page count and checks the response status and format. It looks up collected rows by data type and external ID, then compares content hashes to record whether each row is new, changed, or unchanged.
- `src/shared/db/council-deep-collector.ts` and `src/shared/db/council-collector-runtime.ts` distinguish request timeouts from HTTP, parsing, and database errors. `docs/research/관악구의회_수집실패_원인분석_2026-08-21.md` in the parent Candidate repository records a previous collection failure and the follow-up checks.

For LocationQuest, I used the approaches to registering official sources, parsing by format, comparing external IDs and hashes, and classifying failures. On the Public Data Portal, I read the specifications for the commercial establishments API, the Good Price Businesses CSV, and the standard datasets for markets, parks, and tourist attractions. I did not run a collector or obtain any rows, products, or entrances during this work. [Public data collection criteria](../QUEST-SYSTEM-CANON.en.md#6-public-data-collection-and-place-publication)

## FSD-lite and Web Architecture

On 2026-12-02, I reviewed two local web projects.

- `docs/architecture-fsd.md` at HEAD `83fa93b1` in `ProjectPersonalFunnelPage/ProjectPersonalFunnelPageWeb` uses four layers, `app`, `features`, `entities`, and `shared`, with explicit public entry points. Features do not reference one another directly, and server-side repositories and UI have separate public entry points.
- In `docs/canon/code-architecture.md` in `ProjectMidElection_Candidate_PR` and `src/shared/db/editorial-source-bundles.repo.ts` at HEAD `05c46c7` in its web subrepository, I confirmed the use of App Router, FSD-lite, `server-only` repositories, and access boundaries between the server and UI.

I applied the dependency direction and server–UI boundaries to LocationQuest. I did not copy features or code from other working products or include them as evidence that LocationQuest ran. [Web architecture canonical spec](../WEB-ARCHITECTURE-CANON.en.md) · [Time limit and photo submission implementation canonical spec](../TIMED-QUEST-EVIDENCE-CANON.en.md)

## Three.js Reference Work and Production Verification

The fishing boat production plan in GameDevResearch `ff3ee8a` identifies OPEN CRAB as the original reference work. The earlier runtime figures come from desktop measurements of OPEN CRAB. This review examined the structure of the current boat GLB in harbor-scene. The composite output from Blender 5.2.0 LTS covered checks of material slots, skins, and clips. It provides no evidence of finished LocationQuest art or mobile performance. [Original production plan](../../references/GameDevResearch/docs/boat-reproduction-plan.md) · [Original graphics analysis](../../references/GameDevResearch/research/analysis/open-crab-graphics-20261109.md) · [3D production canonical spec](../THREEJS-ART-PRODUCTION-CANON.en.md)

## Design and Writing Sources

On 2026-12-02, a search of `/Users/sokol/Git` found 981 `SKILL.md` files after excluding dependencies and Git internals. Filtering by names related to writing, editing, UI copy, and design yielded 199 files across 26 parent paths. After deduplicating by file hash, we compared the names and descriptions of the 38 versions and reviewed the following sources for rules relevant to LocationQuest.

| Local source | Principles adopted |
| --- | --- |
| `funnel-applications`, `funnel-content`, `funnel-copy-audit`, and `governance/COPY_REVIEW.md` from SaaS `ProjectPersonalFunnelPage` and the repositories under Web. We also compared `sass-content`, `sass-applications`, and `sass-review-publication` preserved in GameDev. | Check who will read the copy and which screen it appears on. Preserve the meaning of the source, the facts, and the translation. Remove false specificity from proposals and cut descriptions of the writing process. Judge sentences in the context where readers will see them. |
| Candidate `ProjectMidElection_Candidate_PR/.agents/skills/write-candidate-report/SKILL.md` and `docs/canon/design-reference.md` 7.5·7.5.2 | Answer the question first. Lead with what the reader needs to decide, who is responsible, and what action to take. Remove copy about the document itself, disclaimers, and self-justification. State the actual conditions briefly. |
| `write-project-text` from the GameDev hub, HeavyMach 1·2, and MachDefense | Tie the writing to what the screen does, what was observed, and what the checks found. State the device, version, and conditions for each result. Distinguish what the user said from what the tools did. |
| `WritingAuthoringKit/packages/writing-authoring/skills/write-with-voice/SKILL.md` and `write-project-text` from Lubyanka and Grimoire | Write the copy the UI needs first. After editing, check that buttons, results, captions, speakers, and numbers retain their meaning. Do not add neutral conclusions or lessons absent from the source. |
| `vasariArtwork/analysis/docs/skills/public-design/anthropics/frontend-design/SKILL.md` | Start the design with actual content from the product. Use numbers, borders, and labels to clarify the order of elements on the screen and how to interact with them. |

On 2026-12-06, we compared `write-project-text` from the GameDev hub, HeavyMach 1·2, MachDefense, Grimoire, and Lubyanka again, along with Lubyanka’s `gemini-writing` and Candidate’s `write-candidate-report`. We added a list of prohibited phrases, a table of suggested rewrites, and checks. [Comparison and adopted rules](../agents/skills/write-locationquest-text/references/sources.en.md)

The source documents, work templates, and publishing procedures for other projects are maintained in their respective repositories. The standards adapted for LocationQuest are in the [writing skill](../agents/skills/write-locationquest-text/SKILL.en.md), the [report and proposal skill](../agents/skills/write-locationquest-report/SKILL.en.md), and the [visual design canonical spec](../VISUAL-DESIGN-CANON.en.md).
