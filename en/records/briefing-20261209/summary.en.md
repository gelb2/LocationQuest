# One-page summary (product)

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/summary.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-page technical briefing](summary.en.md)

2026-12-09 · Baseline commit on develop `9f5c65e8` (12-09 13:39 KST) · Based on chapters 0–4 and the baseline and troubleshooting chapters of this briefing · Figures come from the numerical ledger (LEDGER.md)

## What we built and what remains

1. **What we built.** A mobile web game where players walk 30 routes and submit photos for 232 missions using the in-game camera in Gwangju, Gyeonggi-do, an operator site (CMS), an integration (MCP) that lets Claude and ChatGPT apps call the game, a 556-tile 3D map of all of Gwangju, and a 2D pixel-art neighborhood map. 12-02 requirements → 12-03 PRD → 12-06 public launch → 12-07 operations suspended at the user's direction.
2. **How we rendered the maps.** A Python build turns public and openly available sources (65 for places and routes, 38 Gwangju geospatial datasets, 556 OSM extracts, and satellite elevation and land cover) into 960m terrain tile files. three.js in the browser fetches only the tiles near the camera, builds meshes on the fly, and renders them. The images were not pre-rendered in Blender (Blender was used only for one pedestrian bridge model in the 12-03 test scene).
3. **The server enforces the game rules.** When a player accepts a mission, the server fixes the deadline using the database clock. It automatically approves only photos taken within 15m of the capture point, with a location error of at most 30m, and within 30 seconds. Mission issuance and validation make no LLM calls. Validation does not use positions drawn on the map.
4. **How we built it.** Codex (gpt-6.2-sol) implemented the game from 12-02 through midday on 12-04 (77 non-merge commits). After the handoff at 12:42 on 12-04, a Claude Code (Opus 5.5) coordinator session and four assigned agents took over. From 12-02 to 12-08 there were 429 non-merge commits (351 with a Claude trailer + 78 without a trailer). The user set the direction (server-side validation, minimal LLM use, 2D and 3D references, and the PRD as the highest authority). The development team chose the values, schemas, and rules.
5. **What remains.** On-site verification covered 0 of 232 locations. 3D frame performance and memory use on an actual iPhone remain unmeasured. The web app automatically approved 9 of 12 location spoofing cases. OSM ODbL attribution is incomplete. Deployment checks have been disabled since the night of 12-06.

## Overview: source data → build → browser → screen

Column 0 is source data, 1 is build, 2 is storage, 3 is server, 4 is browser, and 5 is screen.

### Nodes

| id | Name | Type | Column | Row | Measured value |
| --- | --- | --- | --- | --- | --- |
| place | Place and route source data | Source | 0 | 0 | 65 sources |
| gis | Gwangju geospatial data | Source | 0 | 1 | 38 datasets |
| osm | OSM extracts | Source | 0 | 2 | 556 extracts |
| sat | Satellite elevation and land cover | Source | 0 | 3 | Copernicus and ESA |
| order | User instructions | Source | 0 | 4 | 56 messages on 12-02~03 |
| canon | PRD and canonical spec | Processing | 1 | 0 | 9 requirements rows |
| course | Route rule assembly | Processing | 1 | 1 | 30 routes · 232 missions |
| tile | Terrain tile build | Processing | 1 | 2 | 556 tiles · 1,333 seconds |
| board | 2D map generation | Processing | 1 | 3 | 335 map images · 5.35MB |
| db | Production DB | Output | 2 | 0 | 17MB (12-07) |
| static | Static deployment | Output | 2 | 1 | 9,454 files · 229MiB |
| api | Server API and DB functions | Validation | 3 | 0 | 0 timer DB requests |
| mcp | MCP server | Processing | 3 | 1 | 4 permissions |
| map3d | 3D mesh generation | Processing | 4 | 0 | 3.42~4.55MiB on first visit |
| web | Player web app | Processing | 4 | 1 | 0.64 seconds to the first 2D screen |
| cam | Camera and location | Source | 4 | 2 | 1280×720 · 30 seconds |
| mission | Mission and results screens | Output | 5 | 0 | 10 points per approval |
| descent | 3D camera descent | Output | 5 | 1 | 3.4 seconds |
| admin | Operator CMS | Output | 5 | 2 | 24 screens · 34 APIs |
| ai | AI apps | Output | 5 | 3 | Claude and ChatGPT |
| gap | Open issues | Issue | 5 | 4 | 0 locations verified on site |

### Edges

| from | to | Label | Supporting figures |
| --- | --- | --- | --- |
| place | course | Cross-check two sources | 8m for stops · 15m elsewhere |
| gis | tile | Buildings, roads, and water | 65,406 buildings from public data |
| osm | tile | Fill gaps | 1,901 OSM buildings |
| sat | tile | Elevation and areas beyond the boundary | Copernicus GLO-30 |
| gis | board | Road surfaces and crosswalks | 335 map images |
| order | canon | Set direction | 56 messages |
| canon | course | Route policy | Time limit formula |
| course | db | Register locations | 232 locations |
| tile | static | Tile files | 3,892 files |
| board | static | Image files | 5,351,458 bytes |
| db | api | DB functions | 4 connections |
| api | mcp | Same functions | 4 permissions |
| static | map3d | Fetch nearby tiles | 3.42~4.55MiB |
| api | web | Routes and missions | 0 timer requests |
| cam | api | Photo and distance | 15m · 30m · 30 seconds |
| web | mission | Accept and submit | Server fixes the deadline |
| map3d | descent | Render meshes | Mac p95 16.7ms |
| api | admin | Review and reports | 6 roles |
| mcp | ai | Tool calls | 4 permissions |
| mission | gap | Field testing pending | 0 of 232 locations |
| ai | gap | No location data | Operator review |

## 7 key decisions

All 30 decisions, along with the other options and the reasons for each choice, are in [chapter 4, section 4.1](product-decisions.en.md).

| Chapter 4 # | Date | Decision | Who | Result |
| --- | --- | --- | --- | --- |
| 2 | 12-02 | Start with a mobile web prototype for one region. Issue missions using server rules and have operators review submissions | The development team decided after the user asked about protecting rewards with client-side logic alone | Foundation of the current product |
| 3 | 12-02 | Identify duplicate missions by four IDs for action, place, target, and completion condition. Issue missions without an LLM | The user raised the question and called for minimal LLM use. The development team chose the four IDs | 0 external LLM calls for proposals, issuance, or validation |
| 4 | 12-03 | Use the Heavy Mech series as the 2D reference and the original OPEN CRAB as the 3D reference. Make the PRD the highest-level canonical spec | User instruction | Map coordinates are excluded from validation (PRD LQ-05) |
| 6 | 12-04 | Separate viewing a mission proposal from accepting it. The server fixes the deadline on acceptance | Development decision (the user warned against DB timers) | 0 API or DB requests to display the seconds |
| 12 | 12-04 | The server automatically approves in-game camera photos taken within 15m of the capture point, with a location error of at most 30m, and within 30 seconds | User instruction | Approved at 5m and 14m. Operator review at 16.5m, with 60m location error, or with no location data |
| 13 | 12-05 | Assign agents separate areas to work on in parallel and serialize deployments | User instruction | Separate sets of files and work directories for each assignment, plus a deployment queue (chapter 3) |
| 27 | 12-06 | Disable all deployment checks | User instruction | On 12-07, 13 routes were missing from the 3D list and the deployment went through (troubleshooting T11 and T12) |

## Questions and where to find the answers

| Question (original or summary) | Who | Where to find the answer | Short answer |
| --- | --- | --- | --- |
| "What source data did you get, where did it come from, and how much was there?" | User | Chapter 1, section 1 | 65 sources for places and routes, 38 Gwangju geospatial datasets, and 556 OSM extracts. The archive folder is 5.5GB |
| "What technical review led to splitting up Gwangju, and why did you split it?" | User | Chapter 2, section 1 | Regions exceeded phone memory and load-time limits, and the map stopped at region boundaries, so we switched to tiles |
| "Why split it into exactly 556 pieces?" | User | Chapter 2, section 2 | That's how many 960m squares (80 cells of the 12m heightmap) intersect Gwangju's boundary. There is no record of building and comparing other sizes |
| "Why make the browser behave this way?" | User | Chapter 2, section 3 | It fetches only tiles near the camera, loads more as the camera moves, and skips rendering beyond the draw distance |
| "Why are those the areas you can descend into for a closer look, and … how did you solve the issues?" | User | Chapter 2, section 4, and the troubleshooting chapter | Only the 29 regions with capture points get detailed treatment. See T13~T15 for graphics issues |
| "Why did you divide the work among agents this way, and how did you minimize stalls?" | User | Chapter 3, sections 1 and 3 | Assign separate sets of files and put deployments in a single queue |
| "Where did you get the ideas for controlling meshes and textures … such as hiding and showing them again?" | User | Chapter 2, section 5, and chapter 0 | User instructions ("Don't sculpt it as one mesh" and "Render less detail at a distance") and game industry practices |
| "How do game developers or 3D specialists optimize large maps?" | User | Chapter 2, section 6 | Game industry practices alongside what LocationQuest did |
| "How many meshes are there, and how are the textures applied?" | User | Chapter 2, section 5, and chapter 2-2 | Meshes grouped by material in each tile, plus the process for texturing building façades |
| "Technical findings and troubleshooting" | User | Troubleshooting chapter | 38 issues with four recurring categories of causes |
| "This is how technical and product decisions were made" | User | Chapter 0-2 and chapter 4, section 4.2 | User instructions go in the PRD, and rules go in one canonical spec |
| "What is the minimum baseline?" | User | Baseline chapter | Tables by area and current pass status |
| "Did you give the map to Claude Code and render it in Blender?" | Toss developer | Conclusion 2, chapter 2, and chapter 0-2, section 3 | No. The Python build creates tile files, and three.js renders them on the fly in the browser. There is no four-column record of why that renderer was chosen. The user's instructions (12-02 21:17 and 23:27) identified three.js for evaluation |
| "I'm curious what the overall flow looks like" | Toss developer | Overview above, flowchart in chapter 1-2, and diagrams in chapter 2-3 | Source data → build → storage → server → browser → screen |
| "Isn't it basically The Sims if you bring the camera down to street level?" | Toss developer | Chapter 2, section 4 | Opening a mission brings the camera down from above the neighborhood to the capture point. In some regions, it goes right down to the street |
| Graphics terms (mesh, texture, rigging, topology) and prerequisites | User | Chapter 0 | Only the pedestrian bridge in the test scene uses rigging. The actual map has none |
| Cross-checking and prioritizing source data | User | Chapter 1-2 | Survey data and official public records take priority. OSM fills gaps, and satellite data covers areas beyond the boundary and water surfaces |
| How to make buildings look like their real-world counterparts | User | Chapter 2-2 | Generate buildings from public source data using rules + model representative buildings individually from street photos |
| Pipeline diagrams showing how multiple sources were combined into outputs | User | Chapter 2-3 | Three diagrams (buildings, terrain and water and bridges, and capture points) |
| AI models used | User | Appendix | Opus 5.5 and Codex gpt-6.2-sol |
| How did you turn a mess of requirements into an interpretation and a plan? | User | Chapter 0-2 | 56 user instructions set the direction, and six review documents filled in the gaps |

## Reading Order

| Order | Chapter | What You'll Learn |
| --- | --- | --- |
| 1 | One-Page Summary | Conclusions and the big picture |
| 2 | Chapter 0. Prerequisites | Terms such as mesh, texture, and LOD |
| 3 | Chapter 0-2. From Requirements to Product | Gaps in the original requirements and instructions from the user |
| 4 | Chapters 1 and 1-2. Sources | What we received, where it came from, and how we cross-checked it |
| 5 | Chapters 2, 2-2, and 2-3. Maps | Tiles, browser behavior, buildings, and schematics |
| 6 | Chapter 3. Agents and Server | How we divided responsibilities, the deployment queue, and server decisions |
| 7 | Chapter 4. Decisions and Game Rules | 30 decisions plus the 15m rule, deadlines, and time limits |
| 8 | Baseline and Troubleshooting Chapters | Criteria, whether they were met, and 38 bugs and incidents |
| 9 | Appendix | AI models used |

If you have 30 minutes, read in this order. One-Page Summary → Chapter 2 → Chapter 4, Section 4.3 → Baseline chapter. The [Presenter Notes](presenter-notes.en.md) give the presentation order.
