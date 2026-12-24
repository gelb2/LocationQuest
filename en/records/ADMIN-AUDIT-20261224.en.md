# Full Audit of the Admin Site

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/ADMIN-AUDIT-20261224.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-24 to 25 · [PRD](../PRD.en.md) · [Operator security](../OPERATOR-SECURITY-CANON.en.md) · [Plan](ADMIN-PLAN-20261224.en.md)

Every admin button we pressed saved its change. Of the saved values, only the ARGOS copy and the operations switches reach the game that is live now. Publishing building settings does not change the map, because the map reads a file shipped with the deployment. Gwangju courses published in the admin site do not appear in production. The Seoul tours and the game mode routes and waves existed only in code, with no screen to edit them, and the Seoul tours are not yet attached to the map on `develop`. There was no screen for visitors, DAU, MAU or suspicious access. This document describes the state before the fixes. The [plan](ADMIN-PLAN-20261224.en.md) covers the fixes.

## How we checked

We put a test account and the Gyeongancheon course into a disposable PostgreSQL 18 database and ran the built app on this computer. In headless Chrome we opened the screens, pressed the buttons and read the database rows to confirm each save. We did not connect to the production database or the production admin site. Rows marked "check" are results of the repository's automated checks, which call the same APIs over HTTP.

## Results by screen

We opened every screen in the menu at 1280px and 390px. All answered 200, with no console errors and no horizontal overflow.

| Screen | What it does | Save confirmed | Reaches the game | Defects and missing features |
| --- | --- | --- | --- | --- |
| Dashboard | Counts of today's work | Read only | — | No visitor count |
| Photo review, past decisions | Decide, recheck and change photo decisions | Check | Scores and rankings follow. No new photos arrive in production while the full game is off | — |
| Place suggestions | Review suggested places | Check | Place database | — |
| Field checks, source differences | Confirm place features | Check | Input for composing courses | — |
| Places | Edit name, entrance and description; pause and resume | Pressed: changing a name published version 2 | Shown on course screens. Places on the Gwangju 3D map are in the map files and do not change | A NUL character in the search returns 500 |
| Buildings | Floors, materials and photos of landmark buildings; restore | Check. The test database has no landmarks, so we did not save on screen | No. Publishing changes `/api/map/buildings`, but the map reads the [settings file](../../game-map/src/mapped/building-settings.js) shipped with it | A NUL character in the search returns 503. The role check table lacks this screen and its APIs |
| Source data and versions | Upload files; approve and exclude candidates | Check | Place database | — |
| Course and quest drafts | Create drafts, add missions, preview, publish, pause and resume | Pressed: published with two missions; two pause and resume records remained | With the full game on, on the home and course screens. Off in production, so not shown | No button to reorder missions. No fields for a course introduction or period |
| Compose by rules | Build a course from conditions | Pressed up to the preview. Saving: check | Same as above | — |
| Programs and participants | Register programs and participants; invite codes | Pressed: registered, created and revoked a code | Used only with the full game on | — |
| ARGOS copy | Edit, approve, publish and restore news and radio messages | Pressed: saved and published a new message | The game code received the published copy unchanged | The publish number grows even when nothing changed |
| AI connections | View and end AI app connections | Check | — | — |
| Members | Find, suspend and reinstate members | Pressed: suspended and reinstated | A suspended member cannot sign in | A NUL character in the search returns 500 |
| AI usage records | View AI tool calls and chats | Read only | — | Missing from the role check table |
| Field results, field errors | Results by place, error counts | Read only | — | — |
| Reports | Reports by period, CSV | Pressed: downloaded the CSV | — | — |
| Scheduled jobs | Cleanup records | Read only | — | — |
| Change and access records | Search by person, target and date | Read only | — | A date that does not exist (`2026-99-99`) returns 500 |
| Accounts and permissions | Create operator accounts; grant and revoke roles | Pressed: created an account and added a role | — | — |
| Settings | Switches for new missions, suggestions and automatic approval | Pressed: saved and set back | The participant API follows at once | — |
| Operational checks | Deployed version, storage and database state | Read only | — | — |

Several screens use the browser's own `<select>` lists, in 18 source files. No code calls `alert`, `confirm` or `prompt`.

## APIs and permissions

We called every method of the 55 admin API files in the ways below. The answers match the rules in [operator security](../OPERATOR-SECURITY-CANON.en.md#browser-bff-and-responses).

| Request | Answer |
| --- | --- |
| No admin session | 401. Sign-in addresses answer 403, and the AI connection address 404 while the operator MCP is off |
| A write from another origin or without an origin | 403 for all |
| Broken or empty body | 400. Only publishing the copy, which reads no body, answers 201 |
| An admin screen without a session | All go to the admin sign-in |

| Addresses | Purpose | Role |
| --- | --- | --- |
| `session`, `session/code`, `session/end` | Sign in and out | None |
| `accounts`, `accounts/[id]/roles`, `accounts/[id]/enrollment` | Operator accounts and roles | Super admin |
| `argos-copy` and `bulk`, `export`, `history`, `import`, `publish`, `restore` under it | Game copy | Super admin |
| `audit`, `settings`, `members/[id]/suspension` | Records, switches, suspension | Super admin |
| `buildings` and `compare`, `item`, `photo`, `publish`, `reference`, `restore`, `rollback`, `settings`, `summary` under it | Building settings | Place admin |
| `places/…`, `place-submissions`, `place-outcomes`, `feature-checks/[id]/photo` | Places, suggestions, field checks | Place admin |
| `sources`, `sources/[id]/rechecks`, `source-candidates/[id]` | Source data | Place admin |
| `sources/compose`, `sources/compose/draft`, `source-candidates/draft` | Compose courses by rules | Quest editor |
| `quest-drafts` and `[id]`, `candidates`, `preview`, `publish`, `revisions` under it | Course drafts | Quest editor; quest publisher to publish |
| `quest-courses/[id]/availability`, `edition` | Pause and reopen | Quest publisher |
| `programs`, `programs/[id]/participants`, `invites` | Programs, participants, invite codes | Quest publisher for programs, super admin for the rest |
| `submissions/[id]/review`, `inspection` | Photo review | Quest reviewer |
| `reports/program` | Report CSV | Quest publisher, super admin |
| `ai-connections` | Operator AI connections | Quest editor, quest publisher |

## Courses: editable values and values in code

| Value | Game mode (ARGOS) | Exploration: 11 Seoul tours | Exploration: Gwangju courses |
| --- | --- | --- | --- |
| Stored in | Code | A list file in the code | Database |
| Starting point | Code. Euljiro 3-ga | First place in the list | First mission |
| Stops and order | Code. 3 on the short route, 5 on the medium, 12 on the long | The order published by the district. Walking paths are computed in advance | Added and removed in the admin site. No reorder button |
| Destination | Code. Sillim-dong for all three | Last place in the list | Last mission |
| Waves and enemies | Code. Six levels, two groups each, 24 at once | — | — |
| Automatic start | Code. The medium route after 10 seconds | — | — |
| Copy | Edited in the admin site | Code | Mission text is built from the place and mission type |
| Visibility | None | None | Pause and resume new missions |
| Introduction, period | None | None | None |
| Visible in production | Yes | No. The list and screen code exist, but no code on `develop` attaches them to the exploration map. `refactor/map-modes-1224` has it | No, the full game is off |

Gwangju courses do not appear in production because the user decided on 2026-12-12 to stop the full game. We ran the same build with both settings. With the full game on, the published course appeared on the home and course screens. With it off, the course address went to the home screen.

## Defects

| No. | Defect | Action |
| --- | --- | --- |
| 1 | A date that does not exist returns 500 in change and access records | Fix |
| 2 | A NUL character in the place, member or building search returns 500 or 503, because PostgreSQL refuses it | Answer 400 at the entrance |
| 3 | The role check table lacks the building screen and APIs and the AI usage records. Direct calls were refused correctly | Add to the table |
| 4 | Missions in a course draft cannot be reordered | Add order buttons |
| 5 | No screen edits the game mode routes, starting point and waves | Build it |
| 6 | No screen edits the visibility, order, introduction and period of the Seoul tours | Build it |
| 7 | No screen for visitors, DAU, MAU and suspicious access. Confirmed by searching the menu, APIs, database schema and worker code | Build it |
| 8 | Publishing building settings does not change the map. No code in `game-map/src` calls `/api/map/buildings` | Fixed on another branch, `fix/admin-leftovers-1225` |
| 9 | The Seoul tour list and screen code exist, but the exploration map on `develop` does not call them, so they do not appear | `refactor/map-modes-1224` attaches them |
| 10 | With the full game off, the mission offer API (`/api/runs/[id]/quests`) still answers 200 to a signed-in participant. The screens are closed | Not fixed here because it is a participant API. Owner: server |

The full web check stopped at registering the Seoul places, past its 180-second limit. The CMS, permission, course, program, photo and member checks before it passed. The computer's load average was above 150 at the time.
