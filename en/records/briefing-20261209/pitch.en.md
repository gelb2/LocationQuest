# Talking points: 30-second overview and three deep dives

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/pitch.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing](summary.en.md)

2026-12-10 · Baseline commit on develop `9f5c65e8` · Definitions and sources for the figures are in the [Numbers Ledger](LEDGER.en.md)

We checked Gemini’s draft meeting talking points (2026-12-10), based solely on the user’s verbal explanation, against the repository records. We kept the structure (a 30-second overview and three deep dives to choose from based on the audience’s interests) and corrected four statements that differed from the records.

## 30-second overview

LocationQuest is a location-based photo mission game. We use Python to combine public data, including GIS building data and building registers from the Ministry of Land, Infrastructure and Transport, small-business listings, and nationwide transit stops, with OpenStreetMap and satellite elevation data. We split all of Gwangju into 556 terrain tiles at 960m, and Three.js loads and renders only the tiles around the camera in real time in the browser. The game runs on Next.js, Vercel, and Neon. It includes an operations CMS, server-controlled deadlines and automatic approval for photo submissions, an MCP server that lets users connect their own Claude or ChatGPT app to the game, and in-game AI chat on the web. A Claude Code coordinator session ran four specialist agents and Codex in parallel to build the full-stack prototype in six days.

## Three deep dives

### 1. Data and rendering: handling 240,000 buildings without crashing the browser

- Source data: We split the expanded extract of 245,412 buildings (58,364 in Gwangju) into 556 tiles at 960m, with 7 layer files per tile. The tiles contain 67,307 buildings.
- Streaming: We load tiles within 820m of the camera, unload tiles beyond 1,500m, prefetch 1.6 seconds ahead, and reuse 16 tile slots. This works like UITableView, which creates only visible cells and reuses them.
- Merging: We merge meshes that share a material within each tile to cut draw calls. At ground level at Gwangju Bus Terminal, drawing the river’s planar reflection only when it was in view brought draw calls from 441 to 332.
- What we tried and dropped: Splitting meshes into 150m cells increased draw calls from 76 to 223 and slowed rendering. We use distance-based level of detail (LOD) only for small objects like trees, signs, and cars. Buildings, terrain, roads, and water use the same geometry at all distances.
- Details: Chapter 2, the diagram in Chapter 2-3, and the glossary in Chapter 0

### 2. AI development workflow: using documentation and defined roles instead of vibe coding

- Setup: One Claude Code coordinator session ran four agents in parallel, covering the server, UI, admin tools, and graphics. Codex tested on physical devices by directly operating iPhone Mirroring and a Galaxy phone. Codex handled implementation from 12-02 through daytime on 12-04, then Claude Code took over.
- Controls: A document hierarchy of PRD → canonical spec → guide → record, one authoritative value per setting in the canonical spec, 9 skills (including courses, regions, environments, migrations, writing, and technical documentation), worktrees per role, and a deployment queue that releases one item at a time.
- What to say candidly: We set up a pre-deployment check gate and disabled it on 12-06 at the user’s direction. When we added a new course on 12-07, 100 3D photo spots went missing (Chapter 6, Troubleshooting).
- MCP is a product feature, not a development tool. Participants and operators connect their own AI apps to the game to find courses and accept and submit missions.
- Details: Chapters 3 and 4, and the model appendix

### 3. Infrastructure and cost: keeping static maps and database content separate on serverless infrastructure

- How we split it: Map assets (tiles, 2D images, and place images) are static files prebuilt with Python on a Mac mini. Places, courses, missions, and photos live in Neon and the operations CMS. The two do not sync in real time. When we add a course, the build tool regenerates the photo spot list, place images, and sharing images. Photo validation does not use the positions drawn on the map, so changes in map quality leave the game rules intact.
- Cost: We use Vercel Pro and Neon Launch (usage-based pricing). LocationQuest used $3.56 in December, all covered by Pro credits, so the bill was 0 won. At 30,000 participants per month, we estimated $218 with the current setup, $138 if we move only the maps to Cloudflare R2, and $52 if we move the entire web app (hosting cost technical review).
- Limit: Map assets ship with the app, bringing the deployment to about 267MB. Adding cities such as Seoul would exceed the deployment size limit, so we would need to serve map assets separately (Seoul expansion plan).
- Details: Chapter 3 and the baseline in Chapter 5

## Gemini’s draft and the corrections

| Gemini’s draft | Assessment | Revised wording | Source |
| --- | --- | --- | --- |
| Process public data from the Ministry of Land, Infrastructure and Transport into a Three.js 3D map | Partly accurate | Combine the ministry’s building data and building registers with small-business listings, transit stops, OpenStreetMap, and satellite elevation data (Copernicus) | Chapter 1, Source data |
| Connect Vercel, Neon DB, the CMS, and Claude MCP to power quests and content | Inaccurate | The rules pipeline and operations CMS create quests and courses. The MCP server connects users’ AI apps to the game | Chapters 1 and 3 |
| Optimize and merge many meshes to keep the browser from crashing | Accurate | Tile streaming, merging by material, instancing, and LOD only for small objects. Splitting meshes into smaller cells failed | Chapter 2 |
| Manage everything solo with Claude MCP and a harness (documentation and verification protocols) | Inaccurate | Development is coordinated through a Claude Code coordinator session, specialist agents, Codex, the document hierarchy, skills, and the deployment queue. MCP is a product feature. The verification gate was disabled on 12-06 | Chapters 3 and 4 |
| Use serverless infrastructure to sync the CMS with 2D/3D map data | Inaccurate | There is no sync. Maps are prebuilt static files, content lives in the database, and the build tool regenerates derived map assets when a course is added | Chapters 2-3 and 6 |
