# Plan for Admin Fixes and Visit Statistics

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/ADMIN-PLAN-20261224.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-24 to 25 · [PRD](../PRD.en.md) · [Audit](ADMIN-AUDIT-20261224.en.md) · [Operator security](../OPERATOR-SECURITY-CANON.en.md)

The order is broken features, visit statistics, then course settings. The server and admin screens are finished on this branch (`feat/admin-stats-1224`). The part of the game that reads the saved values sits in files other sessions are editing, so it was handed over as diffs and then, at the coordinator session's request, added on `feat/admin-course-live-1225`. The Seoul tour button appears on the map once `refactor/map-modes-1224` is merged.

## Order

| Step | Work | Done when |
| --- | --- | --- |
| 1 | Fix defects 1 to 4 of the audit | A date that does not exist shows a message and a NUL character answers 400. The role check table includes the missing screens. Missions have up and down buttons |
| 2 | Build visit statistics | `/admin/visits` shows visits, unique browsers, DAU, WAU, MAU, mode entries, devices, sources, countries and suspicious access |
| 3 | Build the screens for the game mode course and the Seoul tours | Saved values come out of the public addresses |
| 4 | The game reads those values once while loading | A map with the diff starts with the saved values, or with the values in the code when none arrive |

## Visit statistics

Visits are counted in a second object of the Durable Object class that runs the app. It does not wake the app object, and the worker configuration and migration tags stay the same. Nothing is written to PostgreSQL. The map sends a signal when it opens and the first time it enters exploration and game mode, at most three per opening, and does not wait for the answer.

The [free plan for Durable Objects](https://developers.cloudflare.com/durable-objects/platform/pricing/) allows 100,000 requests, 100,000 row writes and 5,000,000 row reads a day. The worker also has 100,000 requests a day.

| Visits a day | Worker requests | Durable Object requests | Row writes | Deleting rows older than 90 days (counted as writes) | Share of free writes |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 100 | 300 | 300 | 300 | 100 | 0.4% |
| 1,000 | 3,000 | 3,000 | 3,000 | 1,000 | 4% |
| 10,000 | 30,000 | 30,000 | 30,000 | 10,000 | 40% |

These are upper bounds, with every visit entering both modes and every browser different. After 30,000 writes in a day, counting stops until the next day. The admin screen's totals are kept for more than 60 seconds to stay within the read limit. Seoul map files also count as worker requests, so at 10,000 visits a day the map reaches the worker limit first.

## Course settings

| Screen | Values | Rules |
| --- | --- | --- |
| Game mode course | Starting point, automatic start time and route, stops and order of the three routes, two enemy groups for six difficulties, simultaneous main attacks, health | Starts at Euljiro 3-ga, passes Hongdae·Daeheung and ends at Sillim-dong. At most 8 tanks, 7 armored vehicles, 5 helicopters and 4 jets |
| Seoul tours | Order, name, introduction, visibility, start and end dates, order of places in a tour | Places are not added or removed. Walking paths come from paths found in advance between every two places |

The two features do not import each other. They share only saving and versions, in `src/shared/server/map-course`. Each save keeps a version and replaces the file the game reads at the same moment. New items take the code's values, and removed items are dropped.

## Files shared with other sessions

| Files | Branches editing them | Handling |
| --- | --- | --- |
| `argos-plans`, `index`, `operation-plan`, `operation`, `waves` in `game-map/src/battle/` | `refactor/map-modes-1224`, `feat/hud-tools-1224`, `feat/cheat-build-1224` | Added on `feat/admin-course-live-1225` |
| `game-map/src/explore/courses/`, `game-map/src/mapped/explorer.js` | `refactor/map-modes-1224`, Seoul tours | Added on `feat/admin-course-live-1225` |
| Building settings | `fix/admin-leftovers-1225` | Not touched |
| `src/app/admin/admin-shell.css`, ARGOS copy | `feat/game-text-cms-1224` | Not touched. New screens keep their styles in their own CSS |

`refactor/map-modes-1224` splits the same code into other files. When the two branches are merged, take that branch's version of the conflicting game files, then apply [the diff for that version](../../records/ADMIN-MAP-COURSE-MODES-20261225.diff) with `git apply` at the repository root. After applying it, run `node verification/explore-page/record.mjs` to record the page opening order again.

## Where the documents disagreed

- **Size of the two groups.** The [battle rules](../../design/BATTLE-CANON.md#웨이브) said both groups are the same size. The admin sets each group, so equal size is now described as the default.
- **Order of the tours.** The [course rules](../../QUEST-COURSE-CANON.md#서울-관광코스) take the order of places from the district's record. The admin screen can now change it, so the district's order is described as the default.
- **Admin screens and outside collectors.** [Operator security](../OPERATOR-SECURITY-CANON.en.md#browser-bff-and-responses) forbids outside analytics on operator responses. Signals are sent only by the public map, never by admin screens.

## Not built

- Introduction and period for Gwangju courses. The full game is off, so they do not appear in production.
- Enemy models, spawn intervals, spread and main attack intervals. The performance tests are based on the current values.
- Adding or removing places in a Seoul tour. Each place needs two sources and new walking paths.
- Replacing the browser's `<select>` lists on existing admin screens. The new screens do not use them.
- An index on `quest_definitions (place_id, entrance_id)`. The [course check](../../src/entities/quest/server/course/mission-spec.ts) reads the whole table, but that takes under 0.4 ms with 478 rows. In a test database grown to 20,000 rows it took 14–30 ms, and 0.2–1.8 ms with the index. Add it once the table passes 20,000 rows.

## Results (2026-12-25)

| Check | Result |
| --- | --- |
| `python3 verification/check-web.py` | Passed, including the Seoul place registration that had stopped during the audit. Run with migration 069 of `feat/game-text-cms-1224` in place |
| All game node tests, the paused API test, the visit storage test | Passed |
| `check_map_courses.py`, `check_migration_tool.py`, `check-postgres.py`, `check_building_store.py` | Passed |
| New screens at 1280px and 390px | Checked in screenshots. The bars on the visit screen were blocked by the content security policy and all had the same length; fixed |
| Saving with the buttons | After saving the starting point, short route and waves, and the order, introduction and visibility of the tours, the public addresses returned the same values. The mission order stayed after saving and reopening |

Merge `feat/game-text-cms-1224` (069) before this branch (070) so that the numbers in `db/migrations` stay consecutive.
