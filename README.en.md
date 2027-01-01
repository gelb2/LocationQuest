<p><a href="README.md">한국어</a> | <b>English</b></p>

# LocationQuest

[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [Documentation map](en/CANONICAL.en.md)

Explore 3D maps of Seoul and Gwangju, Gyeonggi-do, in your browser. In ARGOS Battle, drive a tank through the same city maps. Map Mode (Seoul Atlas) and Game Mode (Seoul Breach) have separate web URLs, and both open without installation or sign-in.

| Quick Launch | Mode | URL |
| --- | --- | --- |
| **Quick Look · Map Mode (Seoul Atlas)** | 3D Seoul & Gwangju City Explorer | **[atlas.sass.studio](https://atlas.sass.studio/)** |
| **Quick Play · Game Mode (Seoul Breach)** | Super-Heavy Tank ARGOS 3D Combat | **[breach.sass.studio](https://breach.sass.studio/)** |
| **Unified Portal (Both Modes)** | Combined Map & Battle Entry | [locationquest.rainmaker8492.workers.dev](https://locationquest.rainmaker8492.workers.dev/) |

> **Notice (2027-01-01)** · OpenAI Codex CLI account deactivation ("Violence" notice) during game development — author statement, email capture, and local log record: **[Read the Codex deactivation record (English)](en/records/CODEX-DEACTIVATION-20270101.en.md)** · **[한국어 원문](records/CODEX-DEACTIVATION-20270101.md)**

<div align="center">

<p>
  <img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-000000?style=flat-square&logo=nextdotjs&logoColor=white">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-087EA4?style=flat-square&logo=react&logoColor=white">
  <img alt="TypeScript 6" src="https://img.shields.io/badge/TypeScript-6-3178C6?style=flat-square&logo=typescript&logoColor=white">
  <img alt="Three.js 0.187" src="https://img.shields.io/badge/Three.js-0.187-111111?style=flat-square&logo=threedotjs&logoColor=white">
  <img alt="PostgreSQL Neon" src="https://img.shields.io/badge/PostgreSQL-Neon-4169E1?style=flat-square&logo=postgresql&logoColor=white">
  <img alt="Cloudflare R2" src="https://img.shields.io/badge/Cloudflare-R2-F38020?style=flat-square&logo=cloudflare&logoColor=white">
  <img alt="Cloudflare Workers hosting" src="https://img.shields.io/badge/Cloudflare_Workers-hosting-F38020?style=flat-square&logo=cloudflareworkers&logoColor=white">
</p>

<a href="https://atlas.sass.studio/"><img src="records/screens-20270101/map-namsan-day.jpg" alt="Seoul Atlas 3D city map showing N Seoul Tower on Namsan and central Seoul on January 1, 2027" width="860"></a>

<p><sub>Real-scale 3D Seoul and Namsan (Seoul Atlas). Live screen on January 1, 2027</sub></p>

</div>

Development began on December 2, 2026. Public quest courses and photo missions have been paused since December 12. You can view walking routes and 25-district Seoul events and places in exploration mode, or connect an AI app to create a private course. [Service direction](en/PRD.en.md#service-direction) · [Seoul walking routes](en/QUEST-COURSE-CANON.en.md#seoul-sightseeing-courses) · [Create a private course](en/AI-CONNECT-GUIDE.en.md)

[Intro Video](#intro-video) · [Home Screen](#home-screen) · [ARGOS Battle](#argos-battle) · [Game Screens](#game-screens) · [Admin Screens](#admin-screens) · [Seoul Map](#seoul-map) · [Web Architecture](#web-architecture) · [CMS](#cms-workflow) · [Source Data](#source-data-count) · [Running the App](#run-locally) · [Namsan Validation Results](#namsan-validation-results) · [Docs](#documentation) · [Development status](#development-status) · [Why I Built This](#why-i-built-this) · [A Word from the Developer](#a-word-from-the-developer) · [License](#license)

## Intro Video

<a href="https://pub-5a0fae5c2dac4ffcae3c0fe065ad047b.r2.dev/media/argos-intro-en.mp4"><img src="records/screens-20261224/argos-intro-en.webp" alt="Preview of the ARGOS intro video: the tank destroys an armored column and helicopters as buildings collapse" width="860"></a>

[Play the video](https://pub-5a0fae5c2dac4ffcae3c0fe065ad047b.r2.dev/media/argos-intro-en.mp4) · Battle in Seoul, 1 min 6 s, 1920×1080. Music by EDLISE, "Machinery Force".

## Home Screen

In the development build, choose Seoul or Gwangju, Gyeonggi-do, on the home screen (`/game-map/index.html`). Select `둘러보기` (Explore) to open the map in its own document (`/game-map/explore.html`) or `아르고스 투입` (Deploy ARGOS) to enter battle in a separate document (`/game-map/battle.html`). To change modes, choose `메인화면으로 나가기` (Exit to the home screen), then pick the other mode. The button is at the upper right in both 2D and 3D exploration and on the battle pause screen. A URL or browser history entry cannot start a battle on its own. [Home and mode entry](en/design/UI-CANON.en.md#choosing-a-city-on-the-home-screen)

<table>
<tr>
<td align="center" width="50%"><a href="https://atlas.sass.studio/"><img src="records/screens-20270101/home-atlas.jpg" alt="Seoul Atlas standalone home screen above 3D Seoul City Hall and Deoksugung Palace" width="420"></a><br><sub>Seoul Atlas (Map Mode · atlas.sass.studio)</sub></td>
<td align="center" width="50%"><a href="https://breach.sass.studio/"><img src="records/screens-20270101/home-breach.jpg" alt="Seoul Breach standalone home screen above 3D Seoul City Hall and Deoksugung Palace" width="420"></a><br><sub>Seoul Breach (Game Mode · breach.sass.studio)</sub></td>
</tr>
</table>

## ARGOS Battle

The tank drives, aims, and fires automatically on the streets you saw in exploration mode. Use the arrow keys, WASD, or the on-screen pad to steer. The tank resumes automatic control three seconds after you release the controls.

<a href="https://breach.sass.studio/"><img src="records/screens-20270101/phone-battle.jpg" alt="Super-heavy tank ARGOS fighting at night in Euljiro 3-ga with battle log, tactical radio, minimap, and gun camera" width="860"></a>
<p><sub>Super-heavy tank ARGOS in combat in Euljiro 3-ga. January 1, 2027</sub></p>

<table>
<tr>
<td align="center" width="50%"><img src="records/screens-20270101/opening-cinematic.jpg" alt="Opening cinematic broadcast reporting Day 7 of the ARGOS runaway crisis" width="420"><br><sub>Opening Cinematic (v1.0.73+)</sub></td>
<td align="center" width="50%"><img src="records/screens-20270101/operation-map.jpg" alt="Seoul operation route planner with 13 departure points and route choices" width="420"><br><sub>Operation Map (Departure &amp; Route)</sub></td>
</tr>
<tr>
<td align="center" width="50%"><img src="records/screens-20270101/battle-waves.jpg" alt="Urban tank combat against enemy armor and aircraft waves in 3D Seoul" width="420"><br><sub>Urban Wave Combat</sub></td>
<td align="center" width="50%"><img src="records/screens-20270101/battle-tactical.jpg" alt="Tactical strikes, radio broadcasts, and HUD in 3D Seoul combat" width="420"><br><sub>Tactical HUD &amp; Radio</sub></td>
</tr>
</table>

- **Operation map.** Pick a starting point among thirteen places in Seoul, then a route through 4, 6, or 13 stops. With no input for 10 seconds, the tank leaves Euljiro 3-ga on the medium route. After Sillim-dong, the end of the route, it returns to Euljiro 3-ga and starts the next lap.
- **Enemies.** Waves draw on eight types each of tanks, armored vehicles, helicopters, and fighter jets.
- **Destruction.** Shells bring buildings down, and falling aircraft wreckage destroys them too. Bridges and overpasses break, except the Han River bridges.
- **On screen.** A minimap and gun camera, the current neighborhood, a log on the left, radio messages at the top, and speech bubbles above the tank.
- **Languages.** Battle text is available in Korean, English, Japanese, and German.

Both modes show ads on the 2D and 3D maps in the development build. Seoul has digital screens, billboards, buses, trucks, and aerial ads. Gwangju has ad trucks and aerial ads. [Map ads](en/SKY-ADS-CANON.en.md)

### Controls

Choose a city on the home screen and select `아르고스 투입` (Deploy ARGOS). For a new Seoul operation, choose a starting point and route. The game displays in landscape.

| Action | Keyboard | Phone and tablet |
| --- | --- | --- |
| Drive yourself | Arrow keys, WASD | Pad on the left |
| Main guns, missiles | Space, Q | Main gun and missile buttons on the right; the tank also fires by itself |
| Next target | R | Target button |
| Strategic strikes | 1, 2, 3, 4, 5 | Open the Tools button and tap a strike |
| Command menu | Tab | Command button |
| Records | H | Records button |
| Pause | Esc | Pause button |

On phones and tablets, use the on-screen pad to steer and the pocket watch to change the map time.

<img src="records/screens-20261224/phone-en.jpg" alt="Battle on a phone in landscape with the driving pad, pocket watch, and icon buttons" width="640">

### Strategic Strikes

Destroying and damaging enemies and scanning places fill the `Breach` gauge. You spend it to call five strikes yourself; autopilot never fires one.

| Key | Strike | Gauge | What it does |
| --- | --- | ---: | --- |
| 1 | Escort tanks | 35% | Four unmanned HT-01 escort tanks drop in and fight alongside you until they are destroyed |
| 2 | IFF invert | 50% | For 45 seconds enemy fighters attack enemy ground forces |
| 3 | Cruise missile salvo | 25% | Eight cruise missiles automatically target and split across enemy tanks and armored vehicles |
| 4 | Rods from God | 25% | A white-hot column strikes the ground you pick and a mushroom cloud rises. Buildings reached by the shock wave collapse |
| 5 | Precision airstrike | 15% | An AS-03 drone strafes a chosen ground line with cannon fire and rockets |

<table>
<tr>
<td align="center" width="50%"><img src="records/screens-20261224/escort-en.jpg" alt="HT-01 escort tanks fighting around the tank" width="420"><br><sub>Escort tanks</sub></td>
<td align="center" width="50%"><img src="records/screens-20261224/rod-en.jpg" alt="Fireball and cloud where Rods from God struck" width="420"><br><sub>Rods from God</sub></td>
</tr>
</table>

### Debrief

Reaching Sillim-dong or stopping a Seoul operation opens a debrief with time, distance, kills, destruction, and strike counts. Choose **Start next run** to depart from Euljiro 3-ga or **To armory** to open the armory. Damage from a battle ended through **Exit to the home screen** does not appear in exploration.

<img src="records/screens-20261224/debrief-en.jpg" alt="Debrief panel showing time, distance, and kills" width="860">

### Armory

Open it from the `Armory` tab on the operation map or the `Armory` button on the pause screen. Orbit the tank, mount or remove secondary turrets on five hardpoints, and set each turret (main gun, missile pod, and five secondary mounts) to Ground, Air, or Both. Loadout and rules of engagement are saved on the device.

<img src="records/screens-20270101/armory.jpg" alt="January 1, 2027 Armory screen with super-heavy tank ARGOS on the left and secondary weapon hardpoints and ROE controls on the right" width="860">

## Game Screens

Gwangju course demo on December 6, 2026. The green image is the test camera feed. [Demo steps](en/DEMO-SCRIPT.en.md)

<table>
<tr>
<td align="center" width="25%"><img src="evidence/demo/02-courses-phone.jpg" alt="Choose a course" width="200"><br><sub>Choose a course</sub></td>
<td align="center" width="25%"><img src="evidence/demo/05-mission-phone.jpg" alt="Mission and time remaining" width="200"><br><sub>Mission and time remaining</sub></td>
<td align="center" width="25%"><img src="evidence/demo/06-photo-phone.jpg" alt="Take and submit a photo" width="200"><br><sub>Take and submit a photo</sub></td>
<td align="center" width="25%"><img src="evidence/demo/10-result-phone.jpg" alt="Success and score" width="200"><br><sub>Success and score</sub></td>
</tr>
</table>

## Admin Screens

<table>
<tr>
<td align="center" width="50%"><img src="evidence/demo/08-admin-home-desktop.jpg" alt="Dashboard: today's tasks and the past 7 days" width="400"><br><sub>Dashboard: today's tasks and the past 7 days</sub></td>
<td align="center" width="50%"><img src="evidence/demo/09-review-desktop.jpg" alt="Photo review: approve · retake · fail" width="400"><br><sub>Photo review: approve · retake · fail</sub></td>
</tr>
</table>

## Seoul Map

All of Seoul, built from public terrain, building, road, river, and bridge data, with trees and landmark models. Tap the place name at the top left to pick a landmark or district. Switch between morning, noon, sunset, and night, or run the time-lapse, and the sky and shadows follow the sun.

<table>
<tr>
<td align="center" width="50%"><img src="records/screens-20270101/map-namsan-day.jpg" alt="Daytime 3D map of Namsan and central Seoul" width="420"><br><sub>Central Seoul &amp; Namsan (Day)</sub></td>
<td align="center" width="50%"><img src="records/screens-20270101/map-seoul-night.jpg" alt="3D night view of Seoul with city lights" width="420"><br><sub>Seoul 3D Night View</sub></td>
</tr>
</table>
<table>
<tr>
<td align="center" width="50%"><img src="records/screens-20270101/map-district.jpg" alt="Seoul district info and landmarks on the 3D map" width="420"><br><sub>District Notes &amp; Landmarks</sub></td>
<td align="center" width="50%"><img src="records/screens-20270101/map-gwangju.jpg" alt="3D map of the Gyeongancheon waterfront in Gwangju from above" width="420"><br><sub>Gyeongancheon, Gwangju (2027-01-01)</sub></td>
</tr>
</table>

<a href="https://atlas.sass.studio/"><img src="records/screens-20270101/map-courses.jpg" alt="Seoul Atlas 3D map with walking courses and public cultural guides" width="860"></a>

The December 15 update changed the N Seoul Tower observation deck walls and the antenna’s steel framework. The changes went live on December 16.

<a href="https://locationquest.rainmaker8492.workers.dev/game-map/index.html?city=seoul&view=3d&spot=37.5512,126.9882&name=N%EC%84%9C%EC%9A%B8%ED%83%80%EC%9B%8C"><img src="records/screens-20261216/tower.jpg" alt="N Seoul Tower and the Namsan forest as shown on the live map" width="860"></a>

<img src="evidence/namsan-tower-1215.webp" alt="N Seoul Tower observation deck walls and antenna framework before the update on the left and after the update on the right" width="860">

### Why the Samgakji area is inaccurate

A word to anyone who forks, clones, or borrows from this project. The Samgakji area on the Seoul map is very inaccurate: the War Memorial of Korea, the Ministry of National Defense in front of it, the former Presidential Office building next to the memorial, and the old Eighth U.S. Army base. Itaewon, including the Hamilton Hotel, is inaccurate too, but the Itaewon nightlife district is a matter of me finding more source data. Samgakji is out of my hands. As I see it, South Korean law leaves me very little I can do there.

Just before the change of government, watchers I took to be from the National Intelligence Service, the Defense Ministry, and the plainclothes police were patrolling this area and keeping night watch even at 4 a.m. I can say that for certain, because dozens of times I drank in Itaewon until dawn and took a morning bus home.

On top of that, this is where the Eighth U.S. Army was garrisoned. Its headquarters has since moved to Pyeongtaek, but English signs saying that this is a U.S. military facility and that entry is forbidden are still up on the wall at the entrance to Haebangchon and on the barbed-wire fences nearby.

This is an area that can't be drawn accurately from public data, so I won't be working on it any further. It is beyond what I can do. I ask for your understanding.

## Web Architecture

The UI and API share a single app built with the Next.js 16 App Router, React 19, and TypeScript. The map is built separately with Three.js 0.187 and Vite and served at `/game-map/` on the same origin. Viewing the map requires no sign-in, database access, or LLM.

```mermaid
flowchart LR
  User["Player browser"] --> Web["Next.js · Cloudflare Worker"]
  Admin["Operator · /admin"] --> Web
  AI["Player AI app · OAuth · MCP"] --> Web
  Web --> DB["PostgreSQL · Neon<br/>Courses · Missions · Decisions · Source data versions"]
  Web --> Photo["Cloudflare R2 · Private<br/>Evidence photos"]
  Web --> Map["Map bundle, Gwangju and Seoul tiles<br/>Static files"]
  Web --> R2["Cloudflare R2<br/>Seoul tiles for earlier releases"]
```

| Folder | Responsibility |
| --- | --- |
| [src/app](src/app/) | Page and API entry points, `/admin` interface, MCP |
| [src/features](src/features/) | UI and server logic for actions such as starting missions, submitting and reviewing photos, managing source data, and editing courses |
| [src/entities](src/entities/) | State rules and queries for accounts, programs, quests, and evidence |
| [src/shared](src/shared/) | Database connection, authentication sessions, photo storage, shared UI |
| [db/migrations](db/migrations/) | SQL migrations for the PostgreSQL schema |
| [game-map](game-map/) | 2D and 3D maps and source data processing code |
| [game-mode](game-mode/) | Tank, weapon, enemy, audio, and input engine (built to `/game-mode/` and linked into city battle) |

Dependencies follow `app → features → entities → shared`. For write requests, the server checks the origin, session, and role, then processes the write in a transaction. [Web Architecture Canonical Spec](en/WEB-ARCHITECTURE-CANON.en.md) · [Infrastructure Canonical Spec](en/INFRASTRUCTURE-MIGRATION-CANON.en.md)

## CMS Workflow

Operators upload public data in `/admin` to create places and publish courses. Selecting place candidates requires no LLM.

### Registering places

```mermaid
flowchart LR
  File["Public data file"] --> Snap["Source data version"] --> Cand["Place candidate"] --> Review["Admin review"] --> Place["Public place"]
```

### Publishing courses and reviewing photos

```mermaid
flowchart LR
  Place["Public place"] --> Draft["Course draft"] --> Publish["Publish"] --> Photo["Receive photo"] --> Judge["Decide photo outcome"]
```

1. **Upload.** The server records the file's SHA-256, byte count, and data reference date, then parses it according to predefined rules. The server and database do not retain the original file. The server accepts 8 data types, including parks, bridges, libraries, museums, and transit stops.
2. **Review.** The place manager approves or rejects each candidate based on the original row and either a second source or an on-site check.
3. **Prepare the course.** The editor drafts a course using public places. The publisher checks the preview and publishes the course.
4. **Review photos.** The reviewer approves the photo, requests a retake, or marks it as failed. Changes to a decision are logged with the reason.

| Role | Responsibility |
| --- | --- |
| Super admin | Manages operator accounts and roles, members, programs, emergency shutdown, and change and access logs |
| Place manager | Manages source data and reviews place candidates and reports |
| Quest editor | Drafts courses |
| Quest publisher | Previews and publishes courses, and stops new issuance |
| Photo reviewer | Decides photo outcomes and reviews them again when needed |

To try public courses and photo submissions, open a test server with the full game enabled. [Full game setting](en/PRD.en.md#service-direction) · [Pipeline Canonical Spec](en/SOURCE-PIPELINE-CANON.en.md) · [Operator Guide](en/OPERATOR-GUIDE.en.md) · [Operations Security Canonical Spec](en/OPERATOR-SECURITY-CANON.en.md)

## Source Data Count

The project received **156 types of source data**. The December 16, 2026 count compared the originals stored on the Mac with the repository records and counted each dataset once.

<details>
<summary>Number of data types by source</summary>

| Source | Number of types |
| --- | --- |
| Public Data Portal | 86 |
| Seoul Open Data Plaza | 63 |
| VWorld GIS Integrated Building Information (Gyeonggi and Seoul) | 1 |
| National Geographic Information Institute seamless digital topographic map | 1 |
| OpenStreetMap | 1 |
| Administrative dong boundaries | 1 |
| Copernicus satellite elevation data | 1 |
| ESA WorldCover land cover | 1 |
| Overture Maps buildings and water surfaces | 1 |
| **Total** | **156** |

</details>

I counted each distinct portal dataset ID as a separate type. Some datasets with different IDs contain the same data, such as the nationwide and Seoul bus stop datasets. The count excludes 8 reference documents from the Korea Heritage Service and Gwangju city websites, as well as building photos. It includes data collected but never used in the maps.

The 65 in the [Place Source Data List](db/places/sources.csv) counts the files used to select places from these sources. It counts each of the 35 OpenStreetMap regional extracts separately. The [Terrain Data List](en/design/TERRAIN-DATA-CANON.en.md#source-data) and [Seoul Data Collection Record](en/records/SEOUL-SOURCES-20261212.en.md) list the provider, terms of use, and version for each dataset.

## Run locally

Node.js 22 is required. The maps and the home screen load without a database.

```sh
git clone https://github.com/gelb2/LocationQuest.git
cd LocationQuest
npm ci
npm run dev
```

Choose the city and mode on the [local home screen](http://127.0.0.1:3000/).

Run `npm run check:cheat` to test exploration, Gwangju battles, Seoul ARGOS, all 32 units, maps, quests, and photo submission in a separate build with a disposable database. Results and screenshots go to `.local-data/validation/`. [Cheat test specification](design/BATTLE-CANON.md#치트-검증판) · [Gwangju and Seoul test record](records/CHEAT-20261221.md)

Run `npm test` for the automated test suite (4,856 tests), `npm run check:docs` for document authority, links, and copy checks, and `npm run check:fsd` for module boundary checks.

Courses, login, and the operator interface require PostgreSQL. [Environment setup](en/INFRASTRUCTURE-MIGRATION-CANON.en.md#1-setup-and-validation-by-environment) · [Map build commands](en/game-map/README.en.md)

## Namsan validation results

On December 16, 2026, 5 of the 5,103 buildings tested in Namsan passed the full checks and 5,098 failed. The project lead approved deploying that map, and it went live the same day.

The map data includes 523 candidate places in Namsan, but checking each building's shape, height, and real-world photos is still unfinished. [Validation results by building and remaining work](en/records/PROJECT-20261216.en.md#limitations-found-in-namsan)

## Documentation

[What the Seoul map completion report measured](research/SEOUL-AI-REPORTS-20261222.md) · Korean report with original research links and [data for 32 areas](research/SEOUL-AI-REPORTS-20261222.csv)

| What you want to do | What to read |
| --- | --- |
| See how map generation, quests, and reviews are implemented | [Technical implementation record](en/records/PROJECT-20261216.en.md) |
| Check the requirements and scope | [PRD](en/PRD.en.md) |
| Find the canonical spec that defines the rules | [Documentation map](en/CANONICAL.en.md) |
| Find the cause and fix of a failure | [Troubleshooting](en/TROUBLESHOOTING.en.md) |
| Daeheung-dong route and script restoration | [Incident report](en/records/INCIDENT-DAEHEUNG-20261227.en.md) |
| Find work orders the agent did not carry out and who refused them | [Refused work orders](en/REFUSED-WORK-ORDERS.en.md) |
| Codex CLI account deactivation ("Violence" notice) during game development | [Codex deactivation record (English)](en/records/CODEX-DEACTIVATION-20270101.en.md) · [한국어](records/CODEX-DEACTIVATION-20270101.md) |
| Use the operator interface | [Operator guide](en/OPERATOR-GUIDE.en.md) |
| Create a personal course from an AI app | [Participant AI connection](en/AI-CONNECT-GUIDE.en.md) |
| Find source data providers and versions | [Terrain data inventory](en/design/TERRAIN-DATA-CANON.en.md#source-data) · [Seoul data collection record](en/records/SEOUL-SOURCES-20261212.en.md) |
| Find research and test records | [Guides and records](en/CANONICAL.en.md#guide-and-record-documents) · [Follow-up work record](en/AUDIT-FOLLOWUP.en.md) |
| Find the initial requirements and the basis for testing | [SaaS handoff materials](en/sass/README.en.md) |
| Contribute to the repository | [Getting started](en/AGENTS.en.md) · [Branch management](en/BRANCH-MANAGEMENT.en.md) · [Documentation changes](en/verification/README.en.md#documentation-changes) |
| Find copies from other repositories used for comparison | [Source index](en/SOURCE-INDEX.en.md) |

<details>
<summary>Repository setup record</summary>

When research began on 2026-12-02, the repository contained 0 working files and only `.git`. The existing initial commit was `e16796aa`, and the branch was develop. The source material work took place in the `research/feasibility-inventory-20261202` branch. Existing GameDev projects and research were compared as a basis for building the maps, and screenshots and videos received on 2026-12-02 were reviewed to see how missions set in real-world locations could be built. [Review of the supplied screenshots and videos](en/records/FIELD-QUEST-REVIEW-20261202.en.md)

</details>

## Development status

v1.0.73 added the opening, music player, radio messages and speech bubbles, and strategic strike buttons. On the development branch, home, exploration, and battle now load as independent documents (`index.html`, `explore.html`, `battle.html`), map and battle code is isolated across 10 module boundaries with zero violations, and iOS WebView memory and reload recovery fixes have landed. [v1.0.73](https://github.com/gelb2/LocationQuest/releases/tag/v1.0.73) · [Independent entry split](https://github.com/gelb2/LocationQuest/pull/1121) · [10-module isolation complete](https://github.com/gelb2/LocationQuest/pull/1125) · [10-module architecture record](records/TEN-MODULE-ARCHITECTURE-20261231.md)

In the December 28, 2026 record, a 120-second battle in the iPhone Air app averaged 26.2 fps and fell to 18.3 fps at the slowest camera angle. The minimum is 40 fps on phones and tablets and 60 fps on Mac and Windows. [Frame measurements](records/FRAME-HANDOVER-20261228.md) · [Device thresholds](en/design/RENDERING-STRATEGY-CANON.en.md#absolute-frame-rate-floor)

## Why I Built This

It started at a business meetup in Gangnam. Someone walked up and asked, "You've built a lot of things—could you make something for me?" They were tinkering around with ChatGPT, so I figured I might as well build it properly: a 3D Pokémon GO-style map, starting with Gwangju, Gyeonggi-do.

I quoted 10 million KRW (roughly standard local freelance rate). Here is how the negotiation went:

- "I thought it'd be under 1 million KRW."
- "I was thinking 1 to 3 million KRW."
- Me: "Fine, 3 million KRW and I'll hand over the entire source code. You handle the backend from there."
- "Actually, I asked you to build it without any capital..."

So I said, "Then I'll build it myself and use it myself—go ahead and leave." Their parting shot on the way out:

> "Still, building something like this will be great experience for you."

That pissed me off enough that I didn't stop at Gwangju—I **crammed all of Seoul into 3D.**

Once the city was standing there, a thought hit me: what's the point of just building a city? Let's wreck the whole thing. I took the motif from a short story I wrote (*The Deer Demon: The Nameless Monster*) and dropped a tank battle mode right onto the Seoul map so you can drive through the streets and blow the buildings and bridges to pieces.

After grinding through endless debugging and burning mountains of tokens, it grew into what LocationQuest is today: a measured 3D map of Seoul and Gwangju, urban-destruction tank combat, and 4,856 automated tests.

I've honestly hung out in Gangnam fewer than ten times in my life. Why did I still bother putting Gangnam into the battle mode? Because that Gangnam business meetup is where I met that client.

## A Word from the Developer

> Roam all of Seoul freely, or smash the whole thing. Built by a solo developer, the project is past the PoC stage and is now in debugging and optimization.

CRUD, MSA, clean architecture, hexagonal architecture: we live in an age when one click supposedly gets you all of it, web, iOS, Android, and server included. I heard somewhere that being a developer these days is no different from getting your face tattooed in America, or an irezumi across your back in Japan. So I figured I might as well go for 3D, supposedly the most brutal thing you can do on the web. I wanted to see it through to the bitter end: how much of what do you have to rework before it runs, right up to the limit where a mobile browser's memory blows out? Mixed into this project are the greed to put an entire city in a browser, the stubbornness to finish a game I designed myself from start to finish, and one last desperate struggle to push all the way through what they say is the hardest territory on the web.

## I leave the verdict to Reddit

I honestly don't know how good my project is. We live in a time when people say you can crank out GTA6 and all of New York City in 10 minutes, as a web game or diorama page that holds 60 fps. So I won't judge it myself. I made this repository public and posted it on Reddit. Take a look at [the Reddit thread](<https://www.reddit.com/r/threejs/s/b5tFcuCAKw>) and judge for yourself.

<details open>
<summary>Reddit comments (December 16, 2026)</summary>

<img src="records/reddit-20261216/who-bit-the-soap.jpg" alt="who_bit_the_soap says the river and building density look great for something called failed, with a reply" width="520">

<img src="records/reddit-20261216/lazd-failure.jpg" alt="lazd asks what made it a failure and whether bridges were the reason, with a reply" width="520">

<img src="records/reddit-20261216/lazd-data.jpg" alt="lazd asks about the data sources and scaling worldwide" width="520">

<img src="records/reddit-20261216/invalidusername.jpg" alt="_invalidusername generates about 95% of buildings procedurally and models only unique ones" width="520">

<img src="records/reddit-20261216/invalidusername-editor.jpg" alt="_invalidusername recommends building the editor and the procedural part first, with the preceding reply" width="520">

<img src="records/reddit-20261216/johannesbonn.jpg" alt="JohannesBonn shares lessons from a driving game set in Bonn and suggests dropping per-building verification and choosing a style" width="520">

</details>

The suggestions were checked against the code. [Technical review](en/records/REDDIT-REVIEW-20261216.en.md)

## PR received from Reddit

The day after the Reddit post, fifteenmania (Magpie Labs) built the [LQM viewer](https://lqm.magpielabs.co.kr/) from this repository's Seoul map and published it on [GitLab](https://gitlab.com/magpielabs-group/lqm-viewer). A copy with its full commit history is at [gelb2/lqm-viewer](https://github.com/gelb2/lqm-viewer). [Record and analysis plan](en/records/LQM-VIEWER-20261218.en.md) · [Optimization analysis](en/records/LQM-ANALYSIS-20261219.en.md) · [Game mode plan](en/records/GAME-MODE-PLAN-20261219.en.md)

Thank you to the owner of that GitLab project. If I am still alive next year, I will definitely take this further.

Contact · [sass.studio](https://sass.studio) · [contact@sass.studio](mailto:contact@sass.studio) · [+82-10-6211-3163](tel:+82-10-6211-3163)

## License

This repository separates licensing across three categories: **(1) source code & technical documentation**, **(2) original creative works (scripts, scenarios, storylines, media, and brand assets)**, and **(3) third-party public data & libraries**.

- **Original source code and technical documentation**: [Apache License 2.0](LICENSE). You may use, modify, and sell them. When you redistribute them, include the license text and the attribution in [NOTICE](NOTICE) (gelb2 and this repository's address), and state that you changed any files you modified.
- **Original creative works (scripts, scenarios, storylines, opening media, original OST, app icons, and store copy)**: [LICENSE-CONTENT](LICENSE-CONTENT) (**All Rights Reserved**, excluded from Apache License 2.0). Reproduction, redistribution, derivative works, or commercial use requires prior written permission from S∆SS Studio.
- **Third-party public data, fonts, and libraries**: Follow their respective original terms listed below.

| Item | Terms |
| --- | --- |
| Original creative scripts, scenarios, storylines, radio broadcasts, and ticker copy (`game-map/src/battle/argos/original/`, `zero-day*.json`, `game-map/src/battle/copy/`, `player-copy.js`, `unit-copy.js`) | [LICENSE-CONTENT](LICENSE-CONTENT) (All Rights Reserved, excluded from Apache 2.0) |
| Opening script/audio/imagery, original OST, app icons, and store copy (`game-map/src/battle/opening/copy.js`, `opening/audio/`, `opening/images/`, `game-mode/public/audio/ost/`, `ios/native/Assets.xcassets/`, `ios/store/`) | [LICENSE-CONTENT](LICENSE-CONTENT) (All Rights Reserved, excluded from Apache 2.0) |
| Public data and map files derived from it | Varies by dataset. [Terrain data inventory](en/design/TERRAIN-DATA-CANON.en.md#source-data) · [Place source data](db/places/sources.csv) |
| Data from OpenStreetMap | ODbL 1.0 |
| Fonts | [SIL Open Font License](src/app/fonts/OFL.txt) |
| 3D map time-lapse | Modeled after [fifteenmania (Magpie Labs)'s lqm-viewer](https://lqm.magpielabs.co.kr/). [MIT License text](game-map/src/mapped/timeline.js) |
| three.js skill documentation | [Original author's MIT License](.agents/skills/LICENSE.threejs-skills) |
| Copies of other repositories in `references/` | [Terms for each repository](en/SOURCE-INDEX.en.md) |
