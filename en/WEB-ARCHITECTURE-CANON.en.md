# Next.js and React Web Architecture Canonical Spec

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../WEB-ARCHITECTURE-CANON.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · [PRD LQ-05·LQ-06](PRD.en.md#first-trial-scope)

**The web UI and API share one app built with Next.js App Router and TypeScript. React uses four layers based on a simplified FSD structure.** The server reads quest, submission, and review status. The browser handles only the camera, location, timers, and uploads. The first implementation follows the [Timed Quests and Photo Verification Implementation Canonical Spec](TIMED-QUEST-EVIDENCE-CANON.en.md). Local, Cloudflare, Neon, and GCP deployment is covered in the [Infrastructure and Migration Canonical Spec](INFRASTRUCTURE-MIGRATION-CANON.en.md).

The course screen shows a task the server has selected for the participant to accept or a task the participant has already accepted. When the participant clicks Accept, the server issues the task and opens the mission screen. Participant AI apps connect through the [Participant MCP](USER-LLM-CANON.en.md#scopes-and-tools). The tools for joining, creating a personal course, accepting a mission, and submitting a photo update game state through the same server functions as the game API. Participants end local test sessions from the home screen. The server clears the session cookie only on same-origin requests.

Links load the destination screen when clicked. Only the primary button for the next mission prefetches its destination. [Link](../src/shared/ui/Link.tsx)

Page layout, colors, buttons, and responsive behavior follow the [Visual Design Canonical Spec](VISUAL-DESIGN-CANON.en.md). The [Mobile Web and Game Map Production Review](research/WEB-GAME-SCREEN-REVIEW.en.md) covers the initial course home, quest, exploration map, and photo submission screens and compares their graphics.

## Anonymous Accounts

User instruction (2026-12-07): "Sign up - nickname / password / re-enter password -> always allow signup / social login is a lower priority". Participants sign up at `/signup` using three fields for nickname, password, and password confirmation, then log in at `/login`. They can also start anonymously without signing up. This is based on the Geojimap bundle analysis in `ProjectRoadRage/research/BENCHMARK_GEOJIMAP.md` §3.3. Geojimap provides anonymous sessions and uses a nickname and password to verify who wrote a post. DC decided to delete names and email addresses and use security codes in place of email. [Boan News report](https://m.boannews.com/html/detail.html?idx=103310)

| Action | Storage and validation |
| --- | --- |
| Sign up | `/signup` takes a nickname, password, and password confirmation. Signup rejects only a duplicate or invalid nickname, a password shorter than 8 characters, or passwords that differ. It shows a one-line error below each affected field. For an anonymous participant, signup adds a nickname to the existing account and preserves its record. For a new participant, signup creates the account and nickname in one transaction, so a duplicate nickname leaves no account behind. After signup, participants are logged in and go to the `next` screen or to the initial screen if no destination is set. [Signup](../src/features/anonymous-account/web.server.ts) |
| Log in | `/login` takes a nickname and password. It only compares them with the stored values, so it accepts nicknames of 2~20 characters and passwords of 1~100 characters. Demo participants log in here with nicknames that contain spaces and passwords set through `password` in the [Demo Record Script](DEMO-SCRIPT.en.md#adding-and-removing-demo-records). On the same screen, participants can select `비밀번호를 잊었습니다` (Forgot password) and use a recovery code to set a new password. If a suspended member enters the correct password, the server returns `이용이 정지된 계정입니다.` (This account is suspended.) without creating a session ([Member Management](OPERATOR-SECURITY-CANON.en.md#member-management)). The participant header shows `로그인 · 회원가입` (Log in · Sign up) before signup and the nickname and `로그아웃` (Log out) after signup. |
| Join anonymously | When a visitor who is logged out clicks Join, the game first shows signup and login options. If the visitor clicks `가입하지 않고 시작` (Start without signing up) below them, the server creates an account and session. The session lasts for 90 days from the date the participant last accepted a mission. |
| Nickname | Nicknames are unique and case-insensitive. The server stores passwords as PBKDF2-SHA256 (100,000 rounds) hashes (`p1`) and still checks the scrypt hashes (`s1`) stored before 2026-12-20. |
| Recovery code | The server generates a 100-bit code and stores only its SHA-256 hash. Signup completes before the code appears. The code is shown once as an overlay on the screen opened after signup and stays visible in that tab until dismissed. Once dismissed, it cannot be viewed again. Using the code to change the password issues a new code and ends all existing sessions. |
| Social account linking | Linking starts from a logged-in account. It adds an `snsType:snsId` value to `accounts.sns_ids`. The server rejects social accounts already linked to another account. |
| Attempt limit | The server allows 10 checks per nickname in 5 minutes. It counts each attempt before comparing credentials. Operator account limits are in [Super Admin Accounts](OPERATOR-SECURITY-CANON.en.md#super-admin-account). |
| Request limits | The [Request Limits](#request-limits) table below lists the limits. Requests that exceed a limit receive `429 TOO_MANY_REQUESTS`. The server stores only network addresses hashed with a server key. Retention cleanup deletes expired entries after a photo submission, mission acceptance, operator sign-in, or AI app connection, at most once per hour. IPv6 requests are counted by the first 64 bits. The address is read from `x-forwarded-for` only; requests without one share the `unknown` count. [Limits](../src/shared/server/request-limit.ts) · [Limits for the Same Network](INFRASTRUCTURE-MIGRATION-CANON.en.md#limits-for-a-shared-network) |
| Delete account | Deletes the nickname, login data, photos, and distance records, and removes the account from the rankings. The server rejects deletion if the account has operator privileges. [Stored Data](PRIVACY-CANON.en.md#stored-data) |
| Super admins and operators | Super admins and operators use separate operator accounts with usernames such as `admin`. They sign in with a username and password at `/admin/login` on the admin site. An account without a password cannot sign in; its first password is set only by the DB owner's password command. Participant accounts cannot receive operator roles. [Super Admin Accounts](OPERATOR-SECURITY-CANON.en.md#super-admin-account) |

Before paying out cash prizes, define the payout terms for cases where one person receives prizes through multiple anonymous accounts.

### Request Limits

The names match the limit names in the code.

| Name | Limit | Counted per | Where it applies |
| --- | --- | --- | --- |
| `join` | 3,000 per hour | Network | New participants without accounts (starting without signing up, joining with an invite code, signing up for the first time, or creating an account when an AI app connection is approved while the game is paused) |
| `password` | 5,000 per hour | Network | Participant login and password recovery, operator login |
| `password_name` | 20 per hour | Nickname. For operators, the username, or the browser if it has signed in before | Login and password recovery for the same name |
| `operator_new` | 4 per 5 minutes | Username | [Operator sign-in](OPERATOR-SECURITY-CANON.en.md#super-admin-account) from browsers that have never signed in to that username |
| `nickname` | 60 per hour | Account | Signup and nickname registration for anonymous accounts |
| `accept` | 200 per hour | Account | Accepting missions, skipping places, joining courses (AI apps and AI chat), and accepting missions from AI apps |
| `photo` | 600 per hour | Account | Creating photo capture sessions and uploading photo files |
| `place` | 200 per hour | Account | Submitting place suggestions |
| `check` | 2,000 per hour | Network | Photo tests for phone checks |
| `checks` | 3,000 per hour | Global | Phone checks |
| `mcp_read` | 20 per minute | Account (network for AI chat when logged out) | AI app tool calls and AI chat tools |
| `mcp_plan` | 60 per hour | Account (network for AI chat when logged out) | `check_plan`, `create_personal_course`, and `submit_photo`, previewing and saving operator drafts, and AI chat responses |
| `mcp_client` | 300 per hour | Network | AI app registration |
| `mcp_document` | 60 per hour | Network | Outbound requests the server makes to read an AI app's metadata document. Documents read within the last 10 minutes and registered apps are not counted |
| `mcp_documents` | 1,000 per hour | Global | The same requests as above |
| `mcp_token` | 3,000 per hour | AI app (network if no app is identified) | Issuing AI connection tokens |
| `mcp_unauthorized` | 3,000 per hour | Network | MCP requests without a token |
| `failures` | 3,000 per hour | Network, counted in the server process's memory | Page error reports (`POST /api/failures`) |

### APIs While the Game Is Paused

Unless `LOCATIONQUEST_FULL_GAME=on`, the first line of each handler reads the [pause switch](../src/shared/service.ts) and answers `404 NOT_FOUND`. This comes before the sign-in check, request limits, the database, external models, and photo transformations. The [paused API test](../verification/check-paused-api.test.mjs) sorts every API in `src/app` into closed and open. A new API in neither list fails the test.

| Group | Closed APIs (under `/api`) |
| --- | --- |
| Sign-up and participant sign-in | `session/signup`, `session/login`, `session/recover`, `session/nickname`, `session/start`, `session/callback` |
| Joining courses and missions | `programs/join`, `programs/[id]/join`, `runs/[runId]/quests`, `runs/[runId]/race`, `quests/[issueId]` and its `expire` and `skip` |
| Photo submission | `capture-sessions` (open, file, discard) and `submissions` under `quests/[issueId]` |
| Rankings and scores | `rankings`, `me/record`, `rewards/[awardId]/claim` |
| AI chat and phone check | `chat/answer`, `chat/tools`, `check` |

The map calls `me/next` and `me/places`, so they stay open and answer with only the participant's personal course and an empty list. The map also uses `visits` to report visits and `map/argos-course`, `map/tours` and `map/sights` to read the courses and the event and place edits saved by operators, so these stay open. AI app connections, personal courses, place reports, stored personal information and its deletion, and operator APIs also stay open. While the game is paused, small photo previews are made only for operators.

## Participant Login in the Production Candidate

Logging out ends only the current web session. Using the browser's Back button to resend an authorization response leaves any later login session active. When an authorization account is linked to a different participant, the server first removes the old link and ends the sessions issued through it. [Additional Tasks A0976–A0978](AUDIT-EXPANSION.en.md)

OpenID Connect is enabled only when the HTTPS game origin, authorization server, and client credentials are configured. The home screen shows public courses in the programs the participant has registered for, their recent missions, and unclaimed rewards. If a visitor opens a mission, course, or place suggestion URL while logged out, the game returns them to that URL after login. The game uses the issuer and user identifier verified by the authorization server to look up a previously registered internal participant. Names and email addresses are never used as account linking keys. Accounts without a link gain no existing account or role.

For a login request, the game stores the callback state, PKCE, and nonce in an encrypted HttpOnly cookie valid for 5 minutes. After validating the ID token's signature and expected values, the game issues a separate game session. The browser receives only a random game session cookie, and the database records only the SHA-256 digest and expiration. The server deletes the corresponding session when the participant ends it from the home screen or an administrator removes the account link. When moving a link to another account, the server first deletes the existing link and its sessions. Local test login and MCP read tokens each use their existing paths. [OpenID Connect Code Exchange](https://github.com/panva/openid-client/blob/main/docs/functions/authorizationCodeGrant.md)

## Lightweight FSD and Dependencies

The [Operations CMS, Accounts, and Web Security Canonical Spec](OPERATOR-SECURITY-CANON.en.md) defines authentication and authorization checks, request scope, and private responses for the operations CMS UI and the browser BFF. Next.js entry points call feature-specific server modules.

| Layer | Responsibility | Access Scope |
| --- | --- | --- |
| `src/app` | Next.js pages, layouts, and Route Handlers, authenticated request entry points, UI composition, and conversion of results into HTTP responses | Explicit feature, domain, and shared entry points |
| `src/features/<이름>` | User actions such as starting missions, taking and submitting photos, and reviewing submissions, including the review UI and server processing | Its own feature internals, `entities`, and `shared` |
| `src/entities/<이름>` | Types, state rules, and repositories for quests and evidence, plus domain UI used by multiple features | Its own domain and `shared`. Features compose across domains |
| `src/shared` | Domain-independent UI, DB connections and transactions, authentication session reads, file storage, and HTTP | Within `shared` |

The design draws on the four layers and explicit public entry points of the SaaS web app, as well as Candidate's App Router, server-side repositories, and rules blocking client access to the DB. Next.js `app` composes screens, so there are no separate `pages` or `widgets` layers. Features cannot reference one another directly or transitively, and circular dependencies are prohibited. When a screen needs multiple features, such as photo submission and review, compose them in `app`. Name public entry points to distinguish read code, UI, and server code. Do not export server-side repositories and browser hooks from the same general-purpose `index.ts`. [Local Reference Sources](sass/SOURCES.en.md#fsd-lite-and-web-architecture)

## Layers of the Map and Game Code

The map and battle code (`game-map/src`, `game-mode/src`) may call only its own layer and the layers allowed in the table below. A file whose layer differs from its folder is named in the [layer list](../verification/map-structure/layers.mjs).

| Layer | Contents | May call |
| --- | --- | --- |
| Base | Reuse pools, buffer and texture release, coordinates and sizes, and the storage, languages, icons, and sound settings both modes share (`shared/`) | Base |
| Map data | Tile numbers and fetching, and the values of water, ground, roads, and woods (`mapped/`) | Base |
| Map drawing | Tile assembly, materials, camera, distant views, the 2D map, billboards (`world-real/`, `pixel-real/`, `illustration/`, `ads/`) | Base, map data |
| Game rules | Tank, weapons, enemies, escort tanks, effects, sound (`game-mode/src`) | Base |
| Battle on the map | Roads, building destruction, waves, armory, and tactical map on the city map (`battle/`) | Base, map data, map drawing, game rules |
| Screen | Entry files, the exploration screen, the music player, and the files that open and close one map | Every layer except cheat |
| Cheat | Scenario setup, cheat panel, and the run-everything check (`cheat/`) | Every layer except screen |

- **Owner of state.** Exactly one module changes a piece of state. Other modules read it or give commands through the functions that module exports. No large object is passed around for several modules to modify. Splitting files while still passing such an object does not count as a split.
- **Assembly.** Split modules do not call one another. One assembly file creates them and hands each only the functions it needs. The [assembly of building destruction](../game-map/src/battle/ruins.js) connects detaching, the collapse queue, the record of ruins, and ground debris this way.
- **Code that runs every frame.** Results are written into buffers and objects created in advance. No new objects are created during battle, and arguments are not collected with `...args`.
- **Access for tests and cheats.** Each module exports its reads and commands as one access point. Cheats and tests call the same functions the game uses. Battle code knows nothing about cheats. The only way into the cheat code is one line in `battle/index.js` guarded by the build value `__LQ_CHEAT__`; a build with the value off contains neither that line nor the `cheat/` folder. [HeavyMach 1 cheat build survey (Korean)](../records/CHEAT-BUILD-SURVEY-20261224.md)
- **Function length.** A new function may have up to 250 lines. Functions that were already longer have their current line count recorded as a [ceiling](../verification/map-structure/known.json). Ceilings only go down.

These boundaries come from the HeavyMach 1 code. Its game rules know nothing about the screen, sound, or storage devices: they take input and time, and return what to draw and what happened. The iOS, Mac, Android, web, and Tauri versions call the same rules and handle their own screen and sound. Our battle moves three.js objects directly, so we carried that boundary over as layers and owners of state. HeavyMach 1 builds a new draw list every frame; we reuse pools and buffers created in advance.

### The Shared Map and the Two Modes

There is one map, and exploration mode and game mode each add their own parts on top of it. The two modes do different work, so they do not call each other. The map does not call either mode. The reasoning is in [Separating the shared map and the two modes](research/MAP-MODES-DESIGN-20261224.en.md).

On the web, the worker closes the other mode and the admin and sign-in paths on `atlas.sass.studio` and `breach.sass.studio`. [Closed paths on the one-mode domains](INFRASTRUCTURE-MIGRATION-CANON.en.md#closed-paths-on-the-one-mode-domains)

| Group | Work | Location | May call |
| --- | --- | --- | --- |
| Shared map | Tile loading, drawing, camera, light, time of day, storage, languages, icons | `mapped/`, `world-real/`, `pixel-real/`, `shared/` | Shared map |
| Exploration mode | Choosing regions and places, sightseeing courses, walking routes, the next place | One folder per task in `explore/` | Shared map |
| Game mode | Start and waypoints, operation routes, deployment, battle, debriefing | `battle/`, `game-mode/src` | Shared map |
| Home and compatible links | Seoul flyover, city selection, settings | `home.html`, `index.html` → `main.js` | Shared map, platform, and ads |
| Explore entry | 2D and 3D, places, courses, and events | `explore.html` → `explore-entry.js` | Exploration, shared map, platform, and ads |
| Battle entry | Operation selection, deployment, recovery, and debrief | `battle.html` → `battle-entry.js` | Battle, shared map, platform, and ads |

- **Openings in the map.** The map offers named functions as the places where a mode plugs in. An entry file creates the mode's module and puts it there. The map does not ask what was plugged in. For game mode, [`battle/on-map/index.js`](../game-map/src/battle/on-map/index.js) goes into the `mode` opening of the [map screen](../game-map/src/world-real/map.js), and the screen starts a deployment or a new sortie only through the `mode` that the map returns.
- **Entry conditions.** [Server map routing](../src/shared/server/map-entry.mjs) selects the HTML document. The browser opens the mode chosen on the home screen. The same tab passes a one-use admission token for the selected document and exact URL. Back, Forward, and shared battle links cannot start a new deployment. Place and course links open their destination after the player chooses Explore in the same city. [Browser entry](../game-map/src/shared/entry-pass.js)
- **What a mode receives.** A mode's module receives only the functions it uses, never the whole map object.
- **Remaining dependencies.** No dependency crosses a mode. `npm run check:fsd` blocks new ones.

#### Where the Map Code Lives

The map screen and the connected map are split into one file per task. Use the tables below to find the file to change. `Old name` is the function name from when everything was in `map.js` and `tile-world.js` (commit `ec1b98007`). When merging a branch that changed those two files, move each change to the file in the same row.

**Map screen.** [`world-real/map.js`](../game-map/src/world-real/map.js) keeps only the assembly, `prepare`, `snapshot`, and `listBuildings`.

| Task | Old name | File now | Name now |
| --- | --- | --- | --- |
| Whether to draw the next picture or rest | `dirty`, `suspended`, `closed`, `veiledAt`, `veil` | `world-real/map/gate.js` | `mark`, `suspend`, `close`, `veil` (delaying the home screen clock is `wait` in `flight.js`) |
| One pass per screen refresh | `frame`, building in spare time | `world-real/map/frames.js` | `frame`, `spareTime` |
| One picture on the ground, screen size | `draw`, `resize`, `applySize` | `world-real/map/picture.js` | `draw`, `resize` |
| Time of day and light | `named`, `easedReach`, `flow`, `relight`, `balanced`, `light` | `world-real/map/light.js` | `named`, `easedReach`, `flow`, `relight`, `set`, `move` |
| One picture of the home screen and descent, landing place | `flightFocus`, `drawFlight`, `descend`, `startFlight`, `resumeFlight`, `clearOperationPreview` | `world-real/map/flight.js` | `focus`, `draw`, `descend`, `start`, `resume`, `dropAim` |
| Preparing the landing tiles while the home screen is up | `warmFlightTile`, `warmFlightPart`, `prepareFlightTile`, `beforeDescent`, `finishFlightUploads` | `world-real/map/flight-tiles.js` | `tile`, `part`, `place`, `landingView`, `uploads` |
| Preparing the home screen, landing, and going back up | `prepareFlightEntry`, `leaveFlight`, `enterFlight` | `world-real/map/flight-entry.js` | `prepare` (its body is `load`), `leave`, `enter` |
| First picture | `firstFrame`, `gatherLights` | `world-real/map/first-picture.js` | `firstPicture`, `gatherLights` |
| Chosen place and its close view | `shifted`, `shot`, `modelAt`, `posts`, `walls`, `showAll` | `world-real/map/places.js` | `shot`, `leave` (formerly `showAll`) |
| Pins, markers, and the walking route | `raised`, pin creation | `world-real/map/marks.js` | `raised`, `setPins`, `rest` |
| Moving the camera to places and neighbourhoods | `focus`, `reset`, `moveTo`, `restore`, `route`, `detailView` | `world-real/map/view.js` | Same names |
| Billboards | `openAds` | `world-real/map/billboards.js` | `open` |
| Building editor, measuring tools | `pick`, `draft`, `look`, `measured`, `labelSample` | `world-real/map/editor.js`, `bench.js`, `sample.js` | `buildingEditor`, `measuringHooks`, `measuredView` |

**Battle on the map.** The battle code that used to be in the map screen is in `battle/on-map/`.

| Task | Old name | File now | Name now |
| --- | --- | --- | --- |
| Turning battle on and off, new sorties, start preview | `setBattle`, `beginBattle`, `resortie`, `startPreview`, `mix`, `abortSortie` | `battle/on-map/index.js` | `setBattle`, `beginBattle`, `resortie`, `previewOperation`, `mix`, `abortSortie` |
| The battle that was made and the one now on | `battle`, `prepared`, `makeBattle` | `battle/on-map/session.js` | `now`, `prepared`, `make` |
| Preparing up to the moment of deployment | `prepareBattle`, `stageBattle` | `battle/on-map/stage.js` | `prepare`, `to` |
| Making the battle and drawing its first picture in advance | `warmBattle`, `warmBehindCover`, `warmStaged` | `battle/on-map/warm.js` | `load` (its body is `build`), `behindCover`, `staged` |
| Battle loaded together with the opening screen | the battle part of `prepareFlightEntry` | `battle/on-map/entry.js` | `battleRider` |
| Returning from battle to exploration | `returnView`, `stageExplore` | `battle/on-map/leave.js` | `view`, `stage` |
| Armory | `openArmory` | `battle/on-map/armory.js` | `open` |
| Where the tank is set down | `battleSite`, `previewPoint` | `battle/on-map/spots.js` | `site`, `point` |
| Unit models | `prepareBattleModels` | `battle/on-map/models.js` | `unitModels` |

**Connected map.** [`world-real/tile-world.js`](../game-map/src/world-real/tile-world.js) still opens and closes tiles (`open`, `close`, `stream`), fetches them (`loadEarly`, `requestTile`), builds them (`prepare`, `nextTask`, `grow`), attaches them (`arrive`, `join`), and flies (`fly`, `warmFlight`, `reserveFlightView`). The files in the table do the rest.

| Task | Old name | File now | Name now |
| --- | --- | --- | --- |
| Looking up tile file names, fetching and canceling transfers, and rereading layers for fine ground plans | `requestNamed`, `requestLayers`, the file request in `draw` passed to `finePlans` | [`world-real/tile-request.js`](../game-map/src/world-real/tile-request.js) | `requestLayers` and `requestFineLayers` of `tileRequest` |
| Position and view of the eye | `inView`, `closeEnough`, `pieceNear`, `watch` | `world-real/tile-sight.js` | `tileSight` |
| Hiding and showing groups | `shownParts` | `world-real/tile-shown.js` | `shownParts` |
| Compiling shaders while running | `weaveQueue` | `world-real/tile-weave.js` | `weaveQueue` |
| Fine ground plans | the bodies of `coarse`, `refine`, `refineNext`, `prepareBattlePlans` | `world-real/tile-fine.js` | `finePlans` |
| Drawing once to prepare shaders | `rehearse`, `shaderKind`, `warmMeshes`, `compileTileScene`, `flightDrawables` | `world-real/tile-warm.js` | `warm`, `battle`, `rehearse` of `tileWarmth`; the others keep their names |
| Trying out a building in the editor | `redraw`, `dropGhost`, `onDrawn` | `world-real/tile-drafts.js` | `tileDrafts` |
| Finding a building by name or position | `buildingIn`, `buildings`, `tileOf`, `buildingAt`, `buildingPoint` | `world-real/tile-lookup.js` | `buildingLookup` |
| Fitting bridge, road, and building records to the data | the first part of `prepare` | `world-real/tile-records.js` | `tileRecordSteps` |
| Fetching and building parts models | the `wanted` part of `prepare` | `world-real/tile-part-models.js` | `loadPartModels` |
| Walls, roofs, foundations, and civic buildings | third of `far` in `prepare`, `shellMesh` | `world-real/tile-buildings.js` | `tileBuildingSteps` |
| Buildings with their own models, such as hanok, terminals, and Namsan Tower | sixth of `far` in `prepare` | `world-real/tile-own-models.js` | `tileOwnModelSteps` |
| Water and its banks | ninth of `far` in `prepare` | `world-real/tile-water.js` | `tileWaterSteps` |
| Trees | tenth of `far` in `prepare` | `world-real/tile-woods.js` | `tileWoodSteps` |
| Signs and objects of bus stops, public buildings, and parks | first of `near` in `prepare` | `world-real/tile-signs.js` | `tileSignSteps` |
| Cars, people, and nearby grass | last two of `near` in `prepare` | `world-real/tile-lively.js` | `tileTrafficSteps`, `tileCrowdSteps` |
| Building trims, shops, and street objects, built square by square | `pieceTasks` | `world-real/tile-pieces.js` | `tilePieces` |

While the building editor (`editor=1`) redraws a building, the old tile stays in place. The new tile is built and uploaded off screen, then replaces the old one within a single frame. If more changes arrive during the build, only the last one is built next. The new tile is built in a spare slot, separate from the map's 16 slots (11 on touch devices), and trades slots with the old tile when it goes up. The spare slot is made at the first change in the editor and does not exist during play. If the tile cannot be drawn, the map sends the editor an empty result and the admin page says "지도에 그리지 못했습니다" (could not draw it on the map).

#### Battle Probe

Cheats read the inside of the battle through [`battle/probe.js`](../game-map/src/battle/probe.js). The battle does not call this file, so a build without cheats does not contain it. Checks that knock down buildings, place enemies, or count the scene and renderer need the objects themselves. They use `window.__battle`, which exists only on debug addresses of the cheat build. [`cheat/inspect.js`](../game-map/src/cheat/inspect.js) sets it, and the production build does not contain it.

| Function | Returns |
| --- | --- |
| `catalog()` | Names of weapons, secondary weapons, mounts, designated strikes, and events |
| `state()` | Battle clock, wave number, count of collapsed buildings, tank position, secondary and main guns, pod gauge, designated strikes, escort tanks, living enemies, and how often each sound has played |
| `watch(name, function)` | Calls the function on every `shot`, `hit`, `damage`, `kill`, `collapse`, or `tick`. Call the returned function to stop listening |
| `close()` | Puts the game's functions back as they were |

- `state()` returns copies. It never hands over battle objects, so changing the result does not change the battle.
- `state()` makes new lists on every call. Use `watch` for values needed every frame.
- An event is sent after the game's function has finished. The next event reuses the event object, so read it only during the call.
- Damage and kills do not carry a weapon name. The probe takes it from the hit just before and clears it at the end of the step.

[Test](../game-map/src/battle-probe.test.js)

## File Structure

```text
src/
  app/                    # Pages, layouts, and Route Handlers. admin/ for operations screens, api/ for HTTP, mcp/ for participant and operations MCP
  features/<행동>/
    ui/                   # Browser components
    server/               # Feature server logic. Keep code also used by plain Node runners free of Next.js-only imports
    index.ts              # Public UI entry point
    web.server.ts         # Next.js server entry point
  entities/<도메인>/
    contract.ts           # State and request/response types and public DTOs
    server/               # Repositories for reads, locks, and updates
    web.server.ts         # Authorization-checked reads for pages and GET requests
  shared/
    server/               # Authentication sessions, PostgreSQL, photo storage, and request limits
    http/                 # Status codes and safe error responses
    ui/                   # Buttons, links, sounds, and status notifications
db/migrations/            # Numbered SQL files
scripts/                  # Operations commands. The photo check runner uses a separate DB role
```

Each feature and domain folder links to its canonical spec on the first line of its entry file. The [Documentation Map](CANONICAL.en.md#canonical-specs-code-and-checks-by-prd-requirement) lists the folders and maps them to requirements.

Keep small amounts of code in one file. Create separate files as distinct responsibilities emerge. Keep DB connections, file tokens, and original file locations out of `*.tsx` UI files, public DTOs, and public schemas. Add `import 'server-only'` to `web.server.ts` and to Next.js-only authentication and server modules. Pages and Route Handlers use these entry points. Keep background check modules used by plain Node runners free of Next.js-only imports. Dependency checks block client references to `server/` and `*.server.ts`. Filenames alone do not block browser dependencies. [Next.js Server and Client Components](https://nextjs.org/docs/app/getting-started/server-and-client-components) · [Next.js Data Security](https://nextjs.org/docs/app/guides/data-security)

## Exploration Map

Select **Map** on the web home or course screen to open the home screen. Confirm the city and select **Explore** to open the browser renderer. The Next.js production build deploys the map bundle at `/game-map/` on the same service. The map bundle assembles the 2D and 3D views and handles their controls. Next.js provides links and serves static files. The map runs separately from the course and photo verification APIs. Opening the map by itself requires no authentication, DB, or LLM. When the game server responds, the map adds visited places, remaining photo locations for the current course, and a button for the next mission. [`GET /api/me/places`](../src/app/api/me/places/route.ts) returns one record per visited place (`name`, `latitude`, `longitude`, and the name and entry point of the most recently completed mission there). A place appears once even if it has two missions or is updated and completed again in a new course version. The response omits visit counts and dates because nothing uses them. The [Terrain Canonical Spec](design/TERRAIN-DATA-CANON.en.md) describes the scene sources and the coordinate format in meters.

To verify a local candidate map build, start the combined server on a separate port after building. From that same address, check the file formats and bytes of the scripts and styles referenced by the static HTML and the chunks referenced by static modules. A stale server on the same port can still serve the HTML while returning 404 for files that changed in the rebuild. In Safari, check that the map renders and the controls work in each mode. [Visual Verification Record](evidence/verification.en.md)

## Next.js Requests and Persistence

Route Handlers run in the Node runtime. They get the user ID from the authentication session and validate the allowed Origin, path, body, and request key for write requests. Feature server code checks resource ownership and roles before starting a transaction or requesting a private file. Repositories handle SQL, constraints, and locks. Responses include only the DTOs the UI uses and the predefined reasons. Rendering without a request does not perform writes such as issuing missions or accepting submissions. Keep private page and API responses out of shared caches. [Next.js Route Handler](https://nextjs.org/docs/app/api-reference/file-conventions/route) · [Next.js Data Security](https://nextjs.org/docs/app/guides/data-security)

The photo submission [Route Handler](../src/app/api/quests/[issueId]/submissions/route.ts) follows these boundaries. `requireWriteOrigin` and `requireActor` check the origin and session, `readBoundedBody` limits the body size, and `requireUuid` and `requestKey` validate the ID and request key. The feature's `finalizePhoto` checks participant ownership and the capture session, determines whether the deadline has passed, and writes to the DB. `json` and `errorResponse` apply the status codes defined in the contract and set `Cache-Control: private, no-store`. Server logs record only the identifiers needed for troubleshooting and the error type. The browser receives no SQL details, private object keys, or authentication tokens. [Shared HTTP Utilities](../src/shared/http/response.ts) · [Authentication](../src/shared/server/auth.ts)

## React UI and State

- **Server components** read initial state directly from server query functions. They make no HTTP requests to their own internal API. They pass DTOs to browser components after checking authorization.
- **Client components** handle browser events where needed, as in `QuestOfferPanel`, `QuestTimer`, `CaptureAndSubmit`, and `ReviewForm`. The view model tracks capture, upload, and submission progress. The UI fetches the state again from the API to display the final result. The timer uses the server time and deadline to calculate the remaining time in the browser. It makes no per-second API calls and sends neither the location nor the remaining time. When the user returns to the screen or reconnects, the UI fetches the state if time remains. When the display reaches 0, it sends one POST to check expiration. The DB clock and stored state determine whether to transition to the expired state.
- **Photo handling** shows each step of requesting permission, taking a photo, previewing it, uploading it to the server, and finalizing the submission. When leaving or re-entering the capture screen, the UI releases the camera stream and revokes the image preview URL. After a refresh, it reloads the existing mission issuance and submission status. It keeps photos and coordinates out of persistent browser storage.
- **Review** shows the specified criteria, file processing status, and photo previews the reviewer is authorized to access. It shows the distance to the capture location alongside the location accuracy, using the values saved by the server. It does not classify the location by adding or subtracting the accuracy from the distance ([Decision Criteria](QUEST-SYSTEM-CANON.en.md#4-photo-location-and-deadline-checks)). The decision request includes the version of the mission issuance record that the UI loaded and the reason for the decision. If another operator has already saved a decision, the UI loads the latest state.

## Search and share previews

Only the home page and courses open to everyone are available to search engines. Personal participant pages and pages that display participant names are excluded. The production URL `https://locationquest.rainmaker8492.workers.dev` has been accessible without signing in since 2026-12-06. On the same day, requests to the production site using the User-Agents of browsers, Googlebot, KakaoTalk, and Slack confirmed that all 18 URLs in the sitemap returned HTTP 200 and served the titles, descriptions, canonical URLs, images, and structured data listed below. [Verification record](AUDIT-FOLLOWUP.en.md#ai-app-connection-guide-and-search-and-share-previews-for-the-public-url) · [PRD LQ-05](PRD.en.md#first-trial-scope)

| Page | Search | Share preview |
| --- | --- | --- |
| Home page `/`, visitor home page | Indexed. Title `LocationQuest · 경기도 광주시 장소 찾기 게임` (LocationQuest · A game about finding places in Gwangju, Gyeonggi-do), game description, and `WebSite` structured data. The canonical URL is `/`. The pre-rendered visitor page uses the same values. | The per-language card below |
| Course `/runs/<코스>` | Only courses open to everyone are indexed. The canonical URL omits `with` and `retry`. Challenge URLs (`with`) are excluded from indexing because they display the sender’s name. Before a player joins, the page includes the course name, description, place count, and image in `TouristTrip` structured data. | A 1200×630 image at `/share/<지도>.jpg` shows the course map with numbered locations, the course name, and the place count. The description includes the place count and the distance, estimated time, and difficulty from the course card. It also says if there is no time limit. |
| Leaderboard | Blocked in robots.txt and marked noindex because it displays participant names. | Main web English card |
| My Records, Saved Personal Info, Missions, Phone Check, Place Reports | noindex. These pages contain no personal information without a session, so robots.txt lets crawlers read the noindex directive. | Main web English card |
| Admin pages, API, MCP | Blocked in robots.txt. Admin pages also use noindex and nofollow. | None |

The home page has 12 cards, one per domain and language (`/share/cards/{main,atlas,breach}-{en,ko,ja,de}.png`, 1200×630). The language is `?lang=en|ko|ja|de`; without it, the q order of `Accept-Language`; otherwise English. `?lang` changes only the preview text and image, not the language the game shows. `og:url` keeps an explicit `lang`. The Worker adds the description, Open Graph, and Twitter tags to the map page HTML and sends `Vary: Accept-Language`. The source HTML bundled into the apps carries none of them. The Next.js home page used with the full game on sends the same values. The map home page of the Vercel rollback deployment has no tags. Other pages outside courses use the main web English card. [Languages and text](../src/shared/server/share-card.mjs) · [Image generator](../scripts/app-icon/cards.mjs) · [Test](../src/shared/server/share-card.test.mjs)

[`/sitemap.xml`](../src/app/sitemap.ts) lists the home page and, while the game is not paused, courses open to everyone. robots.txt also names the sitemap of the [district pages](#district-pages). While the game is paused, course pages are noindex and stay out of the sitemap. If business operator information is available, it also lists the privacy policy and the terms for location services. `LOCATIONQUEST_WEB_ORIGIN` supplies the base URL for sitemap entries and the Sitemap line in [`/robots.txt`](../src/app/robots.ts). If the variable is unset, the sitemap is empty. The course list shares the 30-minute cache used by visitor lookups. The [share image generator](../db/places/build_share.mjs) creates course images from the course maps and photo locations. Structured data includes only facts visible on the page. It omits place names because the page does not show them before a player joins. [Verification script](../verification/check-search-meta.mjs)

## District pages

The app bundles four public indexes, 100 district pages and `/seoul-events/map.json` together. Mac, Windows, iPhone and iPad use this set for the directory and map pins. The app window accepts only local map and district pages. Source records and editorial tools stay outside the bundle. The bundled data is the public files that [`npm run districts:pull`](../scripts/pull-seoul-directory.mjs) fetches from the production address into `~/Library/Application Support/LocationQuest/districts-public`. Pulling and bundling replace leftover Korean from the [hand-written tables](SOURCE-PIPELINE-CANON.en.md#translating-district-news). Both stop if any Hangul remains in the English, Japanese or German event names, event venues, place names, opening hours or closing days. Street addresses stay as the source gives them.

Events and places to visit in Seoul's 25 districts are shown in Korean, English, Japanese and German. The first readers are visitors from abroad and people viewing the portfolio (user instruction, 2026-12-26). The data comes from [Collecting district news](SOURCE-PIPELINE-CANON.en.md#collecting-district-news).

| Address | Page |
| --- | --- |
| `/en/seoul` (also `ko`, `ja`, `de`) | The 25 districts and Seoul's festivals. This is the first page to show as a portfolio. `/seoul` leads to it in the browser's language. |
| `/en/seoul/jongno` | One district: events on now, events coming up, cancelled or postponed events, [events in nearby districts and annual festivals](SOURCE-PIPELINE-CANON.en.md#nearby-districts-and-annual-festivals), and places to visit with their [hours](SOURCE-PIPELINE-CANON.en.md#hours-of-museums-traditional-markets-and-palaces) |
| `/seoul-events/map.json` | Events and places to visit in four languages, read by the map. Only those with a known position are included |
| `/seoul-events/reader-directory.json` | The app's district index. It finds a district by item ID and takes events and places without map coordinates from the public district pages |
| `/seoul-events/reader-index.json` | The app's list of original addresses, one for each public item address. It is empty where there is no original |
| `/seoul-events/health.json` | Whether the last collection, pages, checks and backup are complete. The GitHub watch reads it |
| `/seoul-events/sitemap.xml` | The addresses of the 104 pages above with their language pairs |

- **Made in advance.** Pages are [HTML made once a day on the Mac](../src/features/manage-sources/districts/pages.mjs), kept under `districts/` in the R2 bucket `locationquest-maps`. The [worker](../cloudflare/districts.mjs) answers with them as they are, without waking the app server or the DB. Opening a page takes one worker request and one R2 read.
- **Readable without scripts.** All text and links are in the HTML. The script hides events that have ended by the Korean date, moves events that have begun to `On now`, and carries the chosen language to the map.
- **Search.** Every page has a title, a description, its canonical address, and its pairs in four languages and `x-default` (English). A district page's structured data has an `Event` for each event with a known venue (dates, venue, any price we could read, and whether it was cancelled, postponed or moved) and a `TouristAttraction` for each place to visit (coordinates and whether it is free; `Place` for luggage storage). The first page lists the addresses of the 25 districts. Descriptions leave out counts of zero. The [search check](../src/features/manage-sources/districts/search.mjs) compares the 104 pages and the sitemap with the text on the pages. The daily job runs it before uploading and adds what is wrong to the problem list on the operator screen. To check a built folder, run `node src/features/manage-sources/districts/search.mjs <folder>`.
- **Dates.** A permanent exhibition or tour that runs for more than a year shows only its last day.
- **Collection.** The publishing checks and operations records use the collection date.
- **Look.** Pages use the colours and rules of the [service screens](design/UI-CANON.en.md#service-screens). They have no card boxes or pictures.

### Event and place sources

The map and district lists open the same [source reader](design/UI-CANON.en.md#source-reader). The public item address is `/{language}/seoul/{district}#{item ID}`. The city index and nearby lists share the item's own district address. Annual festivals show the last recorded dates. Opening an item address on the web finds that item and opens the reader. Past events follow the district directory's date rules.

The web module renders the public title, venue, dates and details and builds the share address. The original opens in a new tab on the web. [Original addresses in tourism data](SOURCE-PIPELINE-CANON.en.md#original-addresses-in-tourism-data) defines which addresses are published. Mac, iPhone and iPad open HTTPS originals in a browser isolated from the game and offer a control to open the external browser. The embedded browser has no connection to the game's data, app commands or app cookies. When an embedded page fails to open, the reader returns to the item details and offers the external browser.

The map and district pages use the same event address for each language. Use the address for the selected language first. When Japanese or German has no dedicated address, use English. Use the default address if neither is available. Keep the default field for earlier map files and app versions. When an operator changes or clears the map address, the map uses that change.

Sharing uses the public item address. Visitors can choose an installed app from the device's share sheet or copy the address. Web and app visitors can also open LINE's share screen where its share URL is supported. [Map data](#district-pages)

## Implementation checks

`npm run check:fsd` reads static and dynamic imports and re-exports in the TypeScript source to check the simplified FSD rules and client dependencies. `npm run build` checks Next.js bundling and types. Local checks use only loopback connections, a temporary PostgreSQL instance, and test accounts. The current test courses use synthetic data. The same command also checks that iOS, Android, and desktop files stay in [their own folders](AGENTS.en.md#platform-folders).

`npm run check:fsd` also reads the map and game code. It fails when a new import goes against the [layers](#layers-of-the-map-and-game-code), a new circular dependency appears, or a function grows past its ceiling. Existing cases are listed, and a fixed case must also be removed from the list. After shortening a function, run `node verification/map-structure/check.mjs --tighten` to lower its ceiling.

`npm run check:names` searches the .js and .mjs files of the map, game, and verification code for names that are neither defined nor imported, and for imports of names the other file does not export. Type checking (`npx tsc`) does not look inside these files. The check also catches words such as `close` and `top` that exist on the browser window, so write `window.` when the window's own name is meant. When a name comes from elsewhere, as in a function that runs inside a page opened by a check, declare it at the top of the file with `/* global name */`. The game code that the headless drive (`verification/drive/world.mjs`) cuts out as text and runs is checked separately, so that each piece uses only the names it is given.

The checks inspect the application’s import graph for imports from higher layers, direct references between features, circular dependencies, and client access to the database or server code. The Next.js build verifies server and client boundaries. Local web checks exercise the full flow from starting a course through taking a photo, receiving the submission, reviewing it, and viewing the result, with the database in the loop. Mobile camera and location permissions are checked on physical devices using the [local HTTPS testing guide](INFRASTRUCTURE-MIGRATION-CANON.en.md#1-setup-and-validation-by-environment). Local tests covered starting a course, viewing course details and the timer, previewing the camera feed, submitting a JPEG, and checking its receipt status. A separate worker handles image checks and processes up to four jobs at a time. Production accounts and the phone workflow require separate verification. [Follow-up run record](AUDIT-FOLLOWUP.en.md)
