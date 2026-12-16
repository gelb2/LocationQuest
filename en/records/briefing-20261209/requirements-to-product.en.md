# From the original requirements to the current product: processing, interpretation, and planning (product)

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/requirements-to-product.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing](summary.en.md)

2026-12-09 · Baseline commit on develop `9f5c65e8` (12-09 13:39 KST) · Sources: records, PRD, canonical specs, work records, and git log at that commit, plus the record of the first Codex session stored outside the repository (started 12-02 20:35, timestamps converted to Korean local time) · [PRD](../../PRD.en.md) · [Common instructions](BRIEF.en.md) · [Decision timeline](product-decisions.en.md)

The initial requirements consisted of nine sentences. They left the target region, users, judging method, map, scale, and operating model undefined. Some requirements conflicted. The user sent 56 messages in the first Codex session from 12-02 21:04 to 12-03 04:16 that set the direction for the review. The user’s instructions during that period covered server-side judging, minimal LLM use, Vercel and Neon, no database timers, terrain data collection, Heavy Mach as the 2D reference and OPEN CRAB as the 3D reference, and the PRD’s authority over all other documents. Within that direction, the development team reviewed three customer videos and five existing game repositories, then wrote six review documents to define values, schemas, and rules. Early on 12-03, the team formalized them in 9 PRD requirement rows and canonical specs for each area. The map appeared on screen in a customer video. The written requirements did not mention it. The user added the map. At 21:17 on 12-02, the user asked the team to collect terrain data and consider “threejs / isometric rendering / layered pixel-art 2d sprites like Heavy Mach, Heavy Mach 2, or Mach Defense to draw shops, forests, parks, rivers, and so on.” At 00:08 on 12-03, the user told the team to start building: “Hey, now make the 2D and 3D game maps and environments, all of it.”

## 1. State of the initial requirements

On 12-02, the user relayed comments from a prospective customer. The team removed repeated entries, fixed only typos where the intended meaning was clear, and saved the result in the [original customer requirements](../CUSTOMER-REQUIREMENTS-20261202.en.md).

| Requirement (summary of the original) | What was defined | What was missing |
| --- | --- | --- |
| 1. Build a brand around AI-directed missions and sell them as game and travel packages | The mission experience is the product | Package format, seller, first deliverable |
| 2. The AI gives orders and the user carries them out. Give the AI a rule so a mission completed in the morning does not come up again | No repeat missions | What counts as the “same mission,” whether the AI writes or selects missions |
| 3. Start with low costs because there is no investment funding. The initial AI tokens come from the user | Low cost | How “user tokens” would be used (the original record says this “was not confirmed”) |
| 4. The speaker is the only person who can go out and do the missions on site. Test whether others can do them the same way | Test reproducibility | Number of testers, location, duration |
| 5. Award cash prizes to users who complete missions successfully | Cash prize proposal | Funding, who pays, success criteria |
| 6. Sell the command prompts used over a month | Sales proposal | What constitutes one item for sale |
| Follow-up: Use photos as proof. Fail the mission if the photo was edited with AI or does not meet the specified conditions | Photo verification, failure conditions | Who judges submissions and how |
| Follow-up: Set a time limit for missions | Time limit | Duration, authoritative clock |
| Follow-up: Some features can be dropped if the scope gets too large. Report development feasibility in a planning document | Scope adjustments allowed, reporting format | Priorities |

The videos and other materials filled in only some of the details missing from the written requirements.

| Item | Original | What other materials showed |
| --- | --- | --- |
| Target region | Unspecified | The user starts in “Gwangju, Gyeonggi-do” in the video ([Review of the supplied footage](../FIELD-QUEST-REVIEW-20261202.en.md)) |
| Users | Unspecified | The video shows one person, the speaker, interacting with an AI chat |
| Judging method | Only “use photos” | The video did not confirm photo submission or GPS-based arrival checks |
| Map | Unspecified | Video 01 shows a map and a wheel for surprise missions at 00:24~00:50 |
| Scale | Unspecified | No record |
| Operating model | Unspecified | No record |
| Devices and platforms | Unspecified | The video shows an AI chat interface |
| Final deliverable | The user guessed that “it may not have been decided yet” | The original record notes this separately as the user’s guess |
| Incomplete phrases | “AI branding,” “a drama or a sto…” | The original record flags the connection between these phrases for clarification |

### Ambiguous or conflicting requirements

| Conflicting requirements | Problem | Interpretation (source document) |
| --- | --- | --- |
| “The AI gives orders” (2) ↔ “Give the AI a rule against repeat missions” (2) ↔ “Low cost” (3) | If the AI writes each mission from scratch, it is hard to detect the same mission phrased differently, and each call costs money | Identify each mission by four IDs: action, location, target, and completion condition. Use server rules to issue missions. Reserve the LLM for editing operator copy ([Pre-PRD technical review](../PRE-PRD-TECHNICAL-REVIEW-20261202.en.md)) |
| “Fail photos edited with AI” (follow-up) ↔ limits of a single photo | A single photo cannot reliably establish whether it was edited or whether the participant actually completed the mission. Provenance data (C2PA) is also incomplete | Have an operator judge submissions in the first trial. Use EXIF and provenance data as supporting signals. Fail the submission if AI editing is confirmed ([Development feasibility review](../FEASIBILITY-PLAN-20261202.en.md)) |
| Missions in the video (5,000 won market food, a 20-minute walk in Cheongseok Park, asking a local for a restaurant recommendation, an item costing 3,000 won or less, singing) ↔ photo verification | A single photo cannot verify a 20-minute walk or a conversation with a local. Prices and inventory change | Limit the first course to actions whose completion conditions can be verified from a photo. Exclude purchase mission candidates if price or availability is uncertain |
| “Cash prizes” (5) ↔ “No investment funding” (3) | Funding, payouts, and appeals are undefined. Location spoofing puts money at stake | Run the first trial through judging without awarding cash prizes. Store scores as game records with no redemption for money or prizes (PRD LQ-04) |
| “Only the speaker can do the missions on site” (4) ↔ “Others do them the same way” (4) | Other people must receive the missions created by one person under the same conditions | Have different participants repeat a fixed course reviewed by an operator, each on their own clock (first paragraph of the PRD) |
| “Time limit” (follow-up) ↔ operator judging | Manual review delays the decision | Use the time the server records receipt of the photo to enforce the deadline. Review can take place after the deadline |
| “User tokens” (3) ↔ entering keys in the app | Accepting participants’ API keys in the app makes the app responsible for managing those keys | Exclude personal API key entry from the trial. This later led to a design where participants connect their own AI app via MCP and their AI plan covers the cost of the conversation (PRD) |

## 2. Interpretation and refinement: how the gaps were filled

### User instructions that guided the review

The user set the topics and direction for the review documents through a series of instructions in the session. The development team worked out the details within each instruction: values, schemas, comparisons of options, and rules.

| Time (KST) | User’s original instructions (relevant excerpts, no summaries) | Resulting documents and decisions |
| --- | --- | --- |
| 12-02 20:39 | “I told you to look through all the repos under gamedev so that when I ask you to assess whether something can be built, you’ll be ready to evaluate whether to do it in 2D or 3D, use pixel art or build it for the web with ThreeJS, and so on.” | Review criteria, hub project survey, comparison of production approaches |
| 12-02 21:17 | “How can we tell if a quest the user received is a duplicate? How can the server … make quests that fit the region? … With things like claiming competitive rewards, I don’t think we can handle this entirely on the client, can we?” … “The point of doing this before writing the prd is to keep hidden problems or technical hurdles from derailing us during implementation.” | Pre-PRD technical review |
| 12-02 21:49 | “I remember Geojimap using Kakao Maps or Naver Map to render the map, but using something else for the actual data about the area. Did you do an in-depth review of the Geojimap website with F12 or similar tools?” | Browser inspection of Geojimap, separation of place data from map provider search responses |
| 12-02 22:39 | “The canonical spec should include the schema for storing places in the Db. I think it should also include a policy that lets both admins and other users register places.” | Place data canonical spec (PRD LQ-01) |
| 12-02 22:58 | “Let’s hold off on adding an LLM. … If the scripts and algorithms can randomly generate a wide enough range of results, I think we can validate the Mvp.” / “Start with Vercel for hosting and Neon for the database, then migrate to gcp if we scale up.” | Mission issuance without an LLM, infrastructure canonical spec |
| 12-02 23:11 | “Running the timer directly in the database looks like it’ll bring the database down. Don’t fucking write code that just ignores things like crashing the server or letting data volume explode.” | 0 API or DB requests from displaying the countdown in seconds (PRD LQ-03) |
| 12-03 01:46~02:01 | “The steps are: I give an instruction -> check whether the prd needs updating and update it if needed -> check whether the documents under it need updating and update them if needed -> change the code -> verify.” / “The prd is the canonical planning spec at the top of the document hierarchy. Every document must reference it, and no document can contradict it.” / “Look at grimoire zenith and reorganize the documentation.” | PRD file and diagram of document relationships (12-03 03:32) |

### Six review documents written on 12-02

| Document | Work done | Conclusion |
| --- | --- | --- |
| [Assessment criteria](../ASSESSMENT-GUIDE-20261202.en.md) | Set the order of evaluation before receiving the request. Compared presentation (2D/3D), art (pixel art/illustration), and implementation (Three.js/Unity/C++) separately and avoided inventing schedule, cost, or frame figures without measurements | The server, location, maps, and external accounts needed fresh research because the existing material provided no verified evidence |
| [Hub project review](../PROJECT-REVIEW-20261202.en.md) | Compared the versions and implementation scope of five repositories: HeavyMach, HeavyMach2, MachDefense, Unity, and GameDevResearch | Reusable work included experience with 2D rendering, mobile web input, and data storage, plus research on Three.js scenes |
| [Implementation options](../IMPLEMENTATION-OPTIONS-20261202.en.md) | Compared 2D+C++, pixel-art 2D, 3D→2D rendering, Unity, Three.js web 3D, and C++ 3D using the available evidence for each | No complete engine could be reused across genres. The Three.js scene renderer is not a game engine |
| [Review of supplied screens](../FIELD-QUEST-REVIEW-20261202.en.md) | Recorded what appeared in 3 videos and the screenshots with timestamps down to the second, and compared four presentation approaches | The screens show a map and a roulette wheel. The videos did not confirm GPS validation, photo submission, payment, or follow-up instructions |
| [Development feasibility review](../FEASIBILITY-PLAN-20261202.en.md) | Proposed the first deliverable, made a table of photo, time, and duplicate checks, and outlined the stages from a manual field test → local web app → first deployment | "A mobile web prototype where players receive a mission in one region, submit a photo within the time limit, and get a decision" |
| [Pre-PRD technical review](../PRE-PRD-TECHNICAL-REVIEW-20261202.en.md) | Covered quest deduplication, server-side regional quest generation, competition and rewards, data and map decisions, and criteria to meet before the PRD | Ran 7 concurrent-request scenarios on local PostgreSQL. Concurrent issuance with the same key, concurrent issuance with different keys, and concurrent claims for the same reward each produced a single record |

### Options and reasons for the choices

| Decision | Options | Choice | Reason (record) |
| --- | --- | --- | --- |
| First deliverable | Manual test with mission cards in a messaging app / mobile web prototype / native app | Mobile web prototype (the manual test remained an option before incurring server costs) | Share it by link and let the system manage issuance records and deadlines |
| Mission generation | AI writes each mission / server rules and approved wording | Server rules. 0 external LLM calls for proposals, issuance, or decisions | The user set the direction (22:58 "Don't rush to add an LLM"). The development team documented the rationale for deduplication and cost. "Connecting an LLM has no effect on receipt, claiming, submission, or rewards" (PRD LQ-02) |
| Detecting duplicate missions | Text comparison / vector similarity / four IDs | Four IDs | Short Korean commands can use similar wording for different places, prices, and actions. Blocking missions based on embedding scores would make decisions hard for operators to explain |
| Photo review | Automated review / operator review | Operator review. Added automatic approval at 15m, 30m, and 30 seconds at the user's direction on 12-04 | A single photo provides limited evidence |
| Starting region | Candidate in the record: the area around Gyeongan Market, Cheongseok Park, and Gyeongancheon Stream | Start in the Gyeongancheon Stream region and expand to all of Gwangju City | Official city materials confirmed how the market, park, and waterfront walking path connect |
| Place data | Map provider search responses / directly verified public places | Cross-check two public datasets and obtain operator approval | Relying on map provider search responses for the place database would put the storage policy at odds with the schedule |
| Initial hosting | Vercel and Neon / GCP | Vercel and Neon, with a move to GCP after measurements | The user directed this (22:58). The development team recorded the migration criteria (load, cost, and recovery) in the canonical spec |

### How user policy and development decisions were documented

The PRD quotes user policy verbatim and includes the date. The document tier rules state that "user policy quoted in the PRD stays verbatim." Development decisions appear without quotation marks in the rules table and rationale column of the relevant canonical spec. [Document tiers](../../CANONICAL.en.md#document-tiers) Instructions from the 12-02~12-03 Codex sessions (minimize LLM use, use Vercel and Neon, prohibit DB timers, and set 2D and 3D standards) do not appear as direct quotes in the PRD. Direct quotes in the PRD begin with instructions from 12-04 onward.

| User policies and instructions quoted verbatim in the PRD | Development decisions recorded in the canonical spec |
| --- | --- |
| "Participants can sign up and log in anonymously and link social media accounts. Store social media IDs as an array in the schema. The super admin logs in. Create the super admin account with the username `admin`. The CMS is a separate admin site." (12-04·12-06) | Deduplicate using four IDs (the user asked the question and the development team supplied the answer), let the server set the deadline at acceptance, and perform 0 writes when retrieving proposals |
| "Sign-up - nickname / password / re-enter password -> always allow sign-up / social login is lower priority" (12-07) | Time limit formula (63m per minute + 5 minutes, minimum 10 minutes), with transit stops placed no farther than halfway along the course |
| "Don't deliberately block it" (12-07, mission acceptance and photo submission by AI apps) | 4 cases that hold automatic approval, plus a travel speed threshold |
| Automatic approval at 15m, 30m, and 30 seconds (12-04), and operator login with a username and password (12-06) — the record gives the dates only | Store only distances and keep original map data outside the DB |

## 3. Why and how 2D and 3D maps were added

**Did the requirements include a map?** The written requirements did not mention one. Customer video 01 showed a map from 00:24~00:50. [Review of supplied screens](../FIELD-QUEST-REVIEW-20261202.en.md)

**Who added it and when?** The user added it. The table follows the order of instructions in the first Codex session (Korea time).

| Time | User's original instruction | Result |
| --- | --- | --- |
| 12-02 21:17 | "I think we should use Geojimap as a benchmark for collecting terrain data and accurately selecting coordinates or shops first -- then if we want to draw shops, forests, parks, rivers, and so on from the terrain data we've collected, there's a lot of groundwork to do: Three.js / isometric / layered 2D pixel sprites and map illustration like HeavyMach, HeavyMach2, or MachDefense / for 3D or isometric Three.js, research how to layer textures, rig models, and build objects before texturing them" | Section 4 of the pre-PRD technical review (data and map production decisions), [Map production review](../../research/MAP-RENDERING-REVIEW.en.md) |
| 12-02 21:49 | "I remember Geojimap using Kakao Maps or Naver Maps to render the map, but using a different source for the local data itself" | Investigated the base map and place data separately. Confirmed in the Geojimap browser that it used a Naver base map and a separate API for restaurant markers, coordinates, menus, and prices |
| 12-02 23:18 | "Now look at the other game projects and the repositories where we researched Three.js, and start reviewing how to build the web screens and game screens" | Reviewed production approaches for the mobile web app and game maps |
| 12-02 23:27 | "If we use Three.js, it has to match the quality of the original harbor scene. That's why I told you to research 3D implementation, including textures and rigging, and put it in the canonical spec" | Canonical spec for Three.js production and review |
| 12-02 23:58 | "Split the canonical visual design spec into UI / graphics rendering / 3D asset creation, layering, and assembly / rigging steps / color tone and style" | 5 canonical design specs |
| 12-03 00:04~00:05 | "Is what you've got open in Chrome supposed to be the finished version?" / "The graphics have to match the original in the Three.js research repo. If they don't reach that level, we won't use them. Put that in the canonical spec" | Recorded the original's quality as the threshold for adopting 3D in the canonical spec |
| 12-03 00:07 | "Hey, did I tell you to use 2D if you couldn't do 3D?" / "Fuck, are you sneaking in something I never said?" | The user pointed out that the development team had added "switch to 2D if 3D falls short of the standard" without being asked (development team's reply at 00:07: "I added the decision to switch to 2D."). The team removed the wording and evaluated 2D and 3D against their own standards |
| 12-03 00:08 | "Hey, the benchmark for 2D is the HeavyMach series / the benchmark for 3D is OPEN CRAB" / "Put it in the canonical spec" / "Now build both the 2D and 3D game maps and their environments" / "Don't report 'completed' or 'done' until you've built all of it" | The first planning commit 41 minutes later (00:49) contained Gyeongancheon Stream 2D and 3D map prototypes, the original Blender bridge model and its GLB, and surface material images |
| 12-03 03:12 | "For the ground or the water, aside from making the meshes, can't you just stack layers of textures in different colors?" | Composited multiple surface layers for the ground and water (PRD LQ-05) |
| 12-03 03:32 | "Looks like we need techniques for putting extra layers and textures between textures and between objects, and adding particles for light reflections or shading to each object … keep looking for new techniques or work out how to layer additional textures until it meets the OPEN CRAB standard" | 03:36~03:44 commits for contact AO (ambient occlusion), layers between materials, a water-edge embankment layer, and surface-normal reflections |
| 12-03 03:43~03:44 | "When you finish the work, mark 2D as the first complete version, and assume the sun is at the upper left like in other 2D and 3D games …" / "Assume the sun is at the upper left in 3D too …" | 03:48 commit "Apply upper-left sunlight to both maps and record the first complete 2D version," plus the upper-left light source in PRD LQ-05 |
| 12-03 03:48 | "Work out how to depict buildings accurately using street-level imagery from Kakao Maps, Naver Maps, Google, and other sources" (recorded as a task) | Task to recreate real building exteriors (03:49) and comparison of seven production approaches (03:50) |
| 12-03 03:58 | "It looks like everything is built, modified, and rendered in one JS file, with no object-oriented design. Review the whole thing" | 04:00~04:10 commits reviewing the renderer and separating map feature assembly, scene lifecycle, and camera logic |
| 12-03 13:22 | "Leave entrance and exit accuracy for later. Right now focus on how closely the buildings along the street match the real ones" | 13:24 commit "Revise the plan to prioritize the real building exteriors visible from Gwangju-daero" |

The 12-02 pre-PRD technical review responded to these instructions by leaving a choice open: "The delivery scope and production costs will vary substantially depending on whether a standard map and missions are enough for the customer or whether making the real region look like a game is central to the project." At 00:08, the user settled that choice with "Build both 2D and 3D." The shared instructions include two remarks the user made to that developer: "Claude, if you keep carving away at one mesh like Codex, I'll kill you today" and "In some regions, go right up to the street."

**Why these levels of map detail were considered.** The map table in the pre-PRD review matched each desired result with a screen and identified what would drive up costs.

| Desired result | Screen | Cost drivers |
| --- | --- | --- |
| Find the real route and complete a mission | Mission card, verified entrance, external map link | Locations, walking routes, photos, operator review |
| A game-like branded screen for one region | Fixed-view map with original illustrations or 2D pixel-art layers | Creating art for each place, managing overlaps and pin placement, and keeping the map legible on mobile |
| A 3D map that users can zoom and rotate | Vector map with extruded buildings and terrain relief | Heights, tiles, mobile performance, and data usage rights |
| A scene users can move through | Real-time 3D in Three.js | Models, UVs, materials, animation, and asset management |

**How 2D and 3D are used.**

| Map | Where it is used | When and why it was chosen |
| --- | --- | --- |
| 2D game map (HeavyMach benchmark) | Gyeongancheon Stream 2D map and switching between 2D and 3D | Following the user's 12-03 03:43 instruction, recorded the version with upper-left lighting as the first complete version (PRD LQ-05) |
| 2D pixel-art neighborhood map | Background for participant screens: 1 city map, 12 course maps, and 96 photo spot maps (48 seconds to generate, 2.2MB total) | On 12-05, built the home, mission, success, and My Record screens in three styles (pixel-art neighborhood map, 3D aerial view, and hexagonal tiles) and compared them at 390px. Only 19 of the 96 locations had 3D images, and a same-size image was 125KB. The hexagonal tiles cropped the photo corners and obscured the order of stops along the route. The team chose the pixel-art neighborhood map (28KB per course map) ([Game board](../../design/UI-CANON.en.md#game-board)) |
| 3D map (OPEN CRAB benchmark) | Browsing courses and opening a mission, which moves the camera down from above the neighborhood to the photo spot and centers the target in the frame | 12-05 11 regions → 12-05 22:27 terrain tiles continuous across region boundaries → 12-06 04:57 556 tiles covering all of Gwangju City (expanded from 167 tiles around the courses) |

**The decision to separate game rules from the map.** After the user suggested looking at the base map and place data separately (21:49), the development team wrote in the 12-02 assessment, “Do not use positions in the artwork as visit coordinates.” The last sentence of PRD LQ-05 reads, “Do not use map display coordinates as actual photo locations or for distance checks.” Photo locations use surveyed coordinates from public data, and the server calculates whether the location is within 15m. The map reads the same place IDs to draw them. The [map production review](../../research/MAP-RENDERING-REVIEW.en.md) noted that this structure lets the team change the artwork without rebuilding quests or verification. As a result, the mission and validation code stayed the same when the 2D map became a pixel-art neighborhood map on 12-05 and when the 3D map expanded to 556 tiles on 12-06. Map render objects are also separate from the original features, and each feature tracks its original ID, source, and collection version (PRD LQ-05).

## 4. Plans developed independently

### How the PRD took shape

1. 12-02: Original requirements record → review criteria → repository survey → production approach comparison → review of supplied screens → feasibility review → pre-PRD technical assessment (topics follow the order of the user instructions above).
2. 12-03 00:49 first planning commit (user instruction: “Commit the current state”): 12 canonical specs (quest issuance, time limits and photos, place data, web architecture, infrastructure, visual design, Three.js production, and 5 canonical design specs: UI, graphics rendering, 3D assets, rigging, and color), a writing skill, and a map prototype.
3. 12-03 00:49 user instruction: “Audit all unresolved issues, including how canonical specs work across documents and how code and assets are generated” → full repository audit (148 tracked files). 01:10 user feedback: “Hey, how did we end up with canonical specs that could conflict?”
4. 12-03 01:46~02:01 The user directed the team to put the PRD at the top of the document hierarchy → 03:32 The team created the PRD file and document relationship diagram and started the work record.
5. 12-04 08:34: 100 tasks with pass criteria. Another 1,000 followed (the user specified the count).

The canonical specs came first, and the PRD followed 3 hours later. The user put the PRD at the top of the hierarchy and set the order for changes to “instruction → PRD → lower-level documents → code → verification.” The development team created a table linking each requirement to its canonical spec, code, and checks, and added document checks. [Full repository audit](../REPOSITORY-AUDIT-20261203.en.md) · [Document relationship diagram](../../CANONICAL.en.md)

### Canonical specs, skills, and agents

| Layer | Contents | Reference |
| --- | --- | --- |
| PRD | Requirements LQ-01~LQ-09: places, quest offers and acceptance, time limits and photos, review and scoring, web and maps, local verification and operations, operations CMS, rankings, privacy | [PRD](../../PRD.en.md) |
| Canonical specs | One canonical spec owns each requirement. Each rule lives in one place | [Table by requirement](../../CANONICAL.en.md#canonical-specs-code-and-checks-by-prd-requirement) |
| Skills | 8 repeatable workflows: writing, reports, estimates, creating regions, rendering map environments, creating courses, registering courses, and applying changes to the production DB | `.agents/skills/` |
| Agents | server (DB, server, checks), product (screens, planning, courses), graphics (maps), cms (operations site, source data pipeline). Each owns a separate set of files | [Parallel work guide](../../agents/team/BRIEF.en.md) |

### The 100 tasks and their priorities

The [task backlog](../../AUDIT-BACKLOG.en.md) has 10 categories: area data, quest counts, offers and duplicates, time limits, photos and EXIF, location, review and rewards, LLMs and costs, 2D and 3D graphics, and testing and infrastructure. The table now has 107 rows (original 100 + 6 Galaxy and MCP follow-ups + 1 map defect reported by the user on 12-07).

| Workstream | Task order | First task |
| --- | --- | --- |
| Server and field testing | 11 → 01 → 12 → 13 → 21 → 22 → 26 | 11: Count missions available for issuance by area (count source features, public places, reviewed actions, unique missions, and missions available today separately) |
| Photos | 41 → 42 → 45 → 51 → 61 | 41: Test what EXIF data is present at each step: web camera, file picker, canvas, and preview |
| Graphics | 81 → 82 → 83 → 84 → 88 | 81: Isolate the cause of the dark gap in the road outside Songjeong Bridge |

The server workstream started with counting missions (11) because the Gyeongancheon Stream map had 1,134 features, while the test DB had 0 missions available for issuance there. Building courses required separate counts for visible map features and missions available for issuance.

### Decisions made without asking the user and decisions referred to the user

The user set the direction for server-managed quests and rewards, minimal LLM use, Vercel and Neon and the migration to GCP, a ban on DB timers, place registration policy, branch rules, 2D and 3D criteria and production, and the PRD at the top of the document hierarchy. The left column lists the values and rules the development team chose within that direction without asking the user.

| Decided without asking (development decisions) | Asked the user or left to the user |
| --- | --- |
| Four IDs define mission identity (used to detect duplicates) | Whether to create a personal course (created after the user decided on 12-06) |
| Fix the deadline on acceptance, issue receipts for retries, and show the timer only in the browser | Enable MCP in production (enabled at the user’s direction on 12-07 02:20) |
| Place verification criteria (15m between two sources, 8m for bus stops) and the half-bus-stop rule | Three options for the share of bus stops in Sinhyeon-dong (4 of 6 places) |
| Time-limit formula and crosswalk rules for walking routes | Photo retention period (photos are currently kept) |
| Offer the next mission while review is pending and allow players to skip places they cannot photograph | Whether to migrate hosting |
| 4 cases where automatic approval is withheld, and request limits | Whether to implement location spoofing defenses in the iOS and Android apps |
| Skip storing coordinates and set a retention period based on provisions of the Location Information Act | Publish the privacy policy and location terms (six business details and publication settings) |
| Adopt the pixel-art neighborhood map for the player screen after comparing three 2D game board designs | Whether to expand to Seoul and what to include (10 decisions) |
| Added an operator authentication app → removed it after the user asked, “Did I tell you to do this crap?” The “Use 2D if 3D doesn’t work” fallback at 12-03 00:07 was also removed after similar feedback | AI hosts and accounts to test, and AI costs for operators |

## 5. Diagram: From original requirements to implementation

Column 0 contains inputs (requirements, videos, user instructions, repositories, and public data), column 1 contains gaps and conflicts, column 2 contains analysis, column 3 contains decisions, column 4 contains canonical specs and plans, and column 5 contains implementation results.

### Nodes

| id | Name | Type | Column | Row | Observed data |
| --- | --- | --- | --- | --- | --- |
| R1 | Original requirements | Input | 0 | 0 | 6 requirements + 3 follow-ups |
| R2 | Client videos and screenshots | Input | 0 | 2 | 3 videos, 5 main missions |
| U1 | User instructions (first Codex session) | Input | 0 | 4 | 56 messages from 12-02 21:04~12-03 04:16 |
| R3 | Existing game and research repositories | Input | 0 | 6 | 5 repositories reviewed |
| R4 | Public data and map sources | Input | 0 | 8 | 9,454 production map files, 229MiB |
| P1 | Gaps | Problem | 1 | 0 | 8 open items: area, users, validation method, map, scale, operations, devices, and deliverables |
| P2 | Conflicting requirements | Problem | 1 | 2 | 7 pairs |
| T1 | Feasibility review | Process | 2 | 0 | 6 rows of validation criteria |
| T2 | Pre-PRD technical assessment | Process | 2 | 2 | 7 DB concurrency conditions |
| T3 | Production approach comparison and review criteria | Process | 2 | 4 | 7 production approaches |
| T4 | Map rendering comparison | Process | 2 | 6 | 4 levels of required output |
| J2 | Development decisions | Decision | 3 | 2 | Rules for assigning canonical specs |
| J3 | Pending user decisions | Decision | 3 | 4 | 5 items (Sinhyeon-dong, photo retention, hosting, Seoul, and app defenses) |
| K1 | PRD | Process | 4 | 1 | 9 requirement rows |
| K2 | Canonical specs and skills | Process | 4 | 3 | 12 canonical specs in the first commit, 8 skills now |
| K3 | Tasks and agents | Process | 4 | 5 | 1,100 tasks, 4 owners |
| O1 | Player website | Result | 5 | 0 | 30 courses, 232 missions |
| O2 | Operations CMS | Result | 5 | 2 | Separate admin site |
| O3 | 2D pixel-art neighborhood map | Result | 5 | 4 | 335 map images, 5.35MB |
| O4 | 3D map | Result | 5 | 6 | 556 tiles |
| O5 | Player AI integration (MCP) | Result | 5 | 8 | 10 of 11 scenarios worked with a real Claude account |
| X1 | Remaining issues | Problem | 5 | 10 | 0 on-site checks, 9 of 12 location spoofing tests passed |

### Edges

| from | to | Label | Supporting figures |
| --- | --- | --- | --- |
| R1 | P1 | Area, map, and scale unspecified | 9 sentences in the original text |
| R1 | P2 | AI instructions, no repeats, low cost, cash prizes | 7 pairs |
| R2 | P1 | Gwangju and the map screen appear only in the video | Video 01, 00:24~00:50 |
| R2 | P2 | Missions that photos cannot verify, and changing prices | 20-minute walk and conversations with residents, 2 missions with price conditions |
| R3 | T3 | Existing work to build on | 5 repositories |
| R4 | T4 | Two maps from the same source data | 1,134 Gyeongancheon Stream features |
| P1 | T1 | Define the first deliverable | Mobile website for one region |
| P2 | T2 | Duplicates, validation, and rewards | One issuance and one claim under concurrent requests |
| P1 | T4 | Map detail level undecided | 4 levels |
| T1 | J2 | Operator review and server-enforced deadlines | 6 rows of validation criteria |
| T2 | J2 | Detect duplicates using four IDs | 7 conditions |
| T3 | J2 | No ready-to-use engine → web | 7 approaches compared |
| T4 | K2 | Separate the base map and place data, with 4 levels of rendering | Validation does not use map display coordinates |
| U1 | T2 | Instruction to identify technical pitfalls | 3 questions at 21:17 (duplicates, area generation, and client limitations) |
| U1 | T4 | Render 2D and 3D from terrain data | 21:17, 00:08 “Make both the 2D and 3D game maps and environments” |
| U1 | K1 | PRD at the top of the document hierarchy | 01:46~02:01, PRD file at 03:32 |
| U1 | K2 | Split visual design into 5 canonical specs, 2D Heavy Mech and 3D OpenCrab | 23:58, 00:08 |
| J2 | J3 | Items that rules could not settle | 5 items |
| J2 | K2 | One canonical spec per rule | 12 canonical specs in the first commit |
| K1 | K2 | PRD → canonical specs | 9 requirement rows |
| K2 | K3 | Tasks and file ownership | 1,100 tasks, 4 owners |
| K3 | O1 | product and server | 30 courses registered |
| K3 | O2 | cms | Role checks for 24 operations screens and 34 APIs |
| K3 | O3 | product | Chosen after comparing three designs |
| K3 | O4 | graphics | 167 → 556 tiles |
| K3 | O5 | server | 4 permissions |
| O1 | X1 | Field testing pending | 0 on-site checks across 232 places |
| O5 | X1 | Photos from AI apps lack location data | Operator review without automatic approval |
