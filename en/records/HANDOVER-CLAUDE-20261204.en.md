# LocationQuest Handoff

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/HANDOVER-CLAUDE-20261204.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-04 · [Top-level product canonical spec](../PRD.en.md) · [Working rules](../AGENTS.en.md)

**This is the handoff record for 2026-12-04.** It captures the version and verification status at that time. The working location, `main` version, direct Safari verification, and count of remaining tasks reflect that date. For current work, follow [Getting started](../AGENTS.en.md) and the [Parallel work guidelines](../agents/team/BRIEF.en.md). For the canonical spec for each requirement, see the [Document map](../CANONICAL.en.md).

## Repository and Versions

The working location is `/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest`. Program and participant registration, the operator login form, mission proposal signing, and fixes for photo retakes are all integrated into `develop`. Branch from `develop` for new work. `main` is at `e16796a`. The remote is the private repository `gelb2/LocationQuest`. Push your working branch and merge it through a PR targeting `develop`.

When taking over work, review the PRD first, then the relevant lower-level canonical specs, then the code, and then verify the result. Branch from the current `develop` and merge back into `develop`. Merge only `develop` into `main`. Use the Mac mini’s existing macOS, Node.js, Python 3, and PostgreSQL 18 setup. Using Docker, Ubuntu, or another Linux environment, or installing a new runtime such as Ruby as a workaround, violates the ADR. Verify browser behavior directly in Safari on the Mac mini. [Branching policy](../BRANCH-MANAGEMENT.en.md) · [Runtime environment ADR](../ADR-001-MACOS-NATIVE.en.md)

## Implementation and Verification

| Scope | Verified results |
| --- | --- |
| Operator CMS | `/admin` provides workflows for operator permissions, programs, quests, and photo review. Superadmins grant and revoke permissions in `/admin/accounts`. The database blocks revocation of the last superadmin’s privileges. Editing, previewing, publishing, and stopping quests in `/admin/quests` were tested in Safari on the Mac mini. Program registration and re-registration in `/admin/programs` were verified in an HTTP-served production build and in Safari on the Mac mini. |
| Participants and photos | The server sets issuance and deadlines. Retrying a photo submission retrieves the same receipt and results in 0 additional writes. Synthetic photos were used to verify four EXIF states, rotation and mirroring, metadata removal from previews, and the review signal for duplicate photos. After uploading actual photo bytes, the OIDC account link was changed, which blocked access to prior issuances, photos, and rewards. |
| BFF and DB | Checks covered OIDC step-up authentication for operators, permission versions, Origin and Host validation, and the script policy on operator pages in Safari. The two PostgreSQL logins for the web app and photo checker were used to verify that 17 prohibited operations were rejected. A bug that left photo hashes in database traces was fixed. `RUNTIME-DB-ACCESS` rejects candidates with missing capture-session permissions or excessive photo checker permissions. It uses 20 candidate checks linked to Lubyanka 0.12.2. |
| Restore | The previous photo backup was missing 4 synthetic files totaling 1,444 bytes. The files were found and added to the backup. The 12 originals and 9 previews matched. The latest integration test compared 20 core PostgreSQL tables before and after restoration. |
| Map and mission counts | The 1,134 map features in the Gyeongancheon Stream handoff and the number of missions eligible for issuance are counted separately. The isolated database had 0 actual public locations and 0 issued missions for Gyeongancheon Stream. The 2D map is a first version based on the Heavy Mech series. Further work on the 3D map will use the OPEN CRAB originals as its reference. |

[Operator CMS, account, and permission policy](../OPERATOR-SECURITY-CANON.en.md) · [Execution record](../AUDIT-FOLLOWUP.en.md) · [SaaS writing materials](../sass/PROGRESS.en.md) · [Graphics review](../evidence/verification.en.md)

## Remaining Verification

- Of 1,100 checks, 958 passed, 0 failed, and 142 remain unverified. `npm run check:audit -- --complete` returns a failure because checks remain unverified. The 3D models still need to be checked against real buildings for distances, roofs, and façades, and compared with the OPEN CRAB originals. [Tasks and reproduction conditions](../AUDIT-EXPANSION.en.md)
- Prioritize the silhouettes, roofs, and façades of real buildings on Gwangju-daero over estimates of entrance locations. Associate the photo capture date, scope of use, and verified building surfaces with the map feature ID. [Building asset canonical spec](../design/ASSET-BUILD-CANON.en.md)
- Review actual locations, entrances, and products in the region, then add missions eligible for issuance. Two participants must complete the same route independently. Verification still needs to cover photos, location data, and EXIF from real phones, along with the cost and error rate of judging AI-generated or AI-edited photos. [Field test](FIELD-QUEST-REVIEW-20261202.en.md) · [Photo research](../research/PHOTO-EVIDENCE-REVIEW-20261203.en.md)
- Use the production candidate to verify production Vercel and Neon, real OIDC multifactor authentication and revocation, private object storage, migration to GCP, and approval and costs for real accounts with external AI providers. If the user has no AI connection, the server serves missions it generates. The web client does not accept or store LLM keys. [Infrastructure canonical spec](../INFRASTRUCTURE-MIGRATION-CANON.en.md) · [Key policy](../LLM-SECRET-CANON.en.md)
- Participants start anonymously and log in with a nickname and password. The Vercel and Neon production candidates are connected. Registering the OIDC client for social login remains. [Production candidate](../INFRASTRUCTURE-MIGRATION-CANON.en.md#current-production-candidate)
