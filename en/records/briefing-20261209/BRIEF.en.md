# Shared Instructions for Technical Briefing Materials (2026-12-09, Coordinator)

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../records/briefing-20261209/BRIEF.md)

[Record](../../CANONICAL.en.md#document-tiers) · 2026-12-09 · [LocationQuest PRD](../../PRD.en.md) · [One-Page Technical Briefing Summary](summary.en.md)

## Purpose
On Friday, brief a Toss developer from the iOS group chat on LocationQuest. Assume they have experience with UIKit and UITableView and are new to 3D and game development. The user's original instructions:

"Tell them what source data we got, where we got it, and how much we got. Explain what technical options we evaluated before splitting Gwangju into tiles, why we split it, why we chose exactly 556 tiles, and why we made the browser behave this way. Explain why you can zoom in close in some regions, whether that caused any technical or graphics issues, and how we solved them. Cover why we divided the work among agents this way and how we kept work from stalling. Explain where we got the ideas for controlling meshes and textures, including hiding and showing them again based on distance. For someone who's only worked with UITableView, explain how game developers and 3D specialists load terrain and object data while keeping large maps fast. Cover how many meshes we use and how we apply textures. Basically, this is a chance to tell them everything we learned technically, what we had to troubleshoot, how we made technical and other decisions to get to the final result, and what minimum standard we set."

The developer's earlier questions: "How'd you build it? Did you feed the map into Claude Code and render it in Blender?", "Just curious about the rough workflow", "If you bring the camera down to street level, isn't that The Sims?" The user said it started with, "Claude, if you keep carving everything out of one mesh like Codex, you're dead today." In some regions, you can get right down to the street.

## Rules
- Use the code, canonical spec, records, evidence, and git log from the `develop` branch of the repository (`/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest`), along with the raw measurements in `.local-data/`. Cite the supporting file and commit for each number. If you find no evidence, write "No record" and leave it at that.
- For each decision, document "what we chose / alternatives / why / measured results." Include approaches we tried that failed.
- The audience is an iOS developer. Explain 3D and game development terms in plain language on first use. Where relevant, use UIKit parallels such as UITableView cell reuse, prefetchDataSource, drawing only visible cells, reuseIdentifier, and image caching.
- Omit the name and analysis of the Galaxy robot game, the client's name, and quoted and contracted amounts. You may name OPEN CRAB and Heavy Mech as points of comparison.
- Use a professional tone, tables, and short paragraphs. Cover only the work and results. Avoid meta commentary, disclaimers, and vague wording.
- Leave the code and operations as they are (operations are paused). Write the results to `/Users/sokol/Git/ProjectGameDev-Hub/LocationQuest/.local-data/docs/briefing/<역할>.md`.
