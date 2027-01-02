# Handoff and Progress (2026-12-13)

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/HANDOFF-CODEX-20261213.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-13 · [LocationQuest PRD](../PRD.en.md) · [Region Procedure](../agents/skills/build-locationquest-region/SKILL.en.md) · [Codex Astra Audit](../../../docs/audits/locationquest-20261213/REPORT.md)

Baseline: develop `3087e8a9` at the time of the audit. Updated 2026-12-13 07:30 KST. Links are relative to the repository root `/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest`.

## Production Scope
- The production site is at `https://locationquest-self.vercel.app` and is password-protected. The latest production deployment was PR #592 and includes Seoul’s Samseong and COEX area.
- The service scope follows the [PRD service direction](../PRD.en.md) and `src/shared/service.ts`.
  - Frozen: participant registration, login, public courses, mission acceptance, photos, and rankings
  - Available: MCP read access and personal courses
- Seoul map files are served from Cloudflare R2 (`locationquest-maps`). See the [Infrastructure Canonical Spec](../INFRASTRUCTURE-MIGRATION-CANON.en.md).
- The production database contains 1,834 locations in Seoul (Namsan, Jongno, Gangnam, Dongdaemun, and Hongdae). The 212 Samseong locations are in unmerged commit `7ef746ae` on server.
- Per the user’s instructions, frame measurements are paused until 2026-12-15 00:50 (`.git/team/frames-off`). After that, measure every region built during the pause.

## User Instructions
- Refine the Seoul regions again using the Gwangju procedure as written. Skipping any of steps 1~7 in the [Region Procedure](../agents/skills/build-locationquest-region/SKILL.en.md) or marking any of them “not applicable” counts as a failure.
- For 3D work, read and follow all eight `.agents/skills/threejs-*` skills.
- Follow the ShuraHall approach (`/Users/sokol/Git/ProjectGameDev-Hub/ShuraHall`, read-only): no primitive shapes, use mesh-utils and a table of parts, capture close-ups in 18 views (6 angles×3 lighting setups), and make a comparison sheet that matches the framing of real photos.
- Model named buildings to match their real exteriors.
- When instructed, clone the agents and run them in parallel.

## Work in Progress (Team Working Copies)
| Working Copy | Owner | Work |
| --- | --- | --- |
| graphics | Namsan and shared file owner | Refine Namsan. Owns shots.mjs, build_courses.py, cities/seoul/landmarks.json, game-map/src/mapped/*, the mesh tools, and the 18-view review tools. The Jamsil work in progress is in a stash |
| gfx-jongno, gfx-gangnam, gfx-dongdaemun, gfx-hongdae, gfx-samseong | Region owners | Refine each region. Do not edit shared files |
| server | server | Astra C01~C04·G03·H01·H03, uncommitted queue improvements, and merging the Samseong locations |
| product, cms, ads | — | Have 2·1·5 unmerged commits, respectively. Preserve them |
| coord2 | Coordinator | Eight three.js skills, mandatory rules, and this handoff |

Landmark references for all 40 regions are in `game-map/.terrain-cache/seoul/places/<구역>-landmarks.json`. The source record is [Seoul Source Data](SEOUL-SOURCES-20261212.en.md).

## Deployment
- From the working copy, use `.agents/team/ship.sh` to ship through develop.
- After resolving the reasons for the hold, deploy to production with `.agents/team/unhold.sh`. Do not run `release.sh` directly.
- Delete working copies and branches after they are merged.
