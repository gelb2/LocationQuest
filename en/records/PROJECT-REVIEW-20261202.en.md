# Survey of Projects Under the Hub

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/PROJECT-REVIEW-20261202.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-02 · [LocationQuest PRD](../PRD.en.md)

This survey reflects the local state as of 2026-12-02. We cross-checked the independent Git repositories at the hub root, the hub’s Git links, and each repository’s worktree list. The games and research projects covered are HeavyMach, HeavyMach2, MachDefense, Unity, and GameDevResearch. LocationQuest is the project this material was collected for. Compatibility is a runner for comparison with the original and does not count as a separate new game.

## Repositories and Versions

| Project | Version used for this survey | Differences from the default working directory |
|---|---|---|
| HeavyMach | Local main `1e220c1a` | Default HEAD `df603d01`, feat/ground-aa. The October docs in the default directory alone cannot establish what was implemented in November |
| HeavyMach2 | Local main `806c9e7e` | Default HEAD `10ff0660`, with a documentation branch and uncommitted changes |
| MachDefense | Local main `450b4487` | Default HEAD `410fdb86`, with earlier HUD work and documentation edits preserved. main includes later airstrike and release changes |
| Unity | Recovery branch `e7e5f57d` | No working checkout under the hub. Inspected the bare Git repository in Documents/Codex |
| GameDevResearch | HEAD `ff3ee8af` | Clean at the start of the survey. Contains in-house prototypes and external case studies |

Full SHAs, branches, dirty states, and worktrees are in [Repository observations](../../evidence/repositories.json). Local main, the latest remote revision, and the installed app version are treated as separate references.

## HeavyMach 1

HeavyMach 1 is a 2D side-scrolling game. It has a C++20 GameSession, combat, world, and save logic, with integrations for Apple, Android, Web/Wasm, and Tauri. We cross-checked the source files and checks registered in CMake against GameSession’s start/tick/touch methods. The project covers the original game and includes work to add new aircraft and ground units.

When evaluating reuse, look at how parts, weapons, and map data are linked, how small images are assembled and how gun muzzles and rotation are handled, how touch, tilt, and keyboard input work, how normal and cheat configurations are separated, and how saves and releases are verified. The current exporter reads the original RawData and authoring JSON to generate RuntimeData. The earlier audit of C++-only unit registration and the later record of data path fixes cover different stages of the project.

Do not cite this project as a case where the original source code was obtained. Distinguish the compatibility runner from the new C++ reconstruction. Assess whether game code coupled to the original values and data can be moved directly into a general-purpose 2D engine.

Evidence — [Architecture](../../references/HeavyMach/docs/public/architecture.md), [GameSession](../../references/HeavyMach/Sources/Core/GameSession.cpp), [Unit creation](../../references/HeavyMach/tools/prepare_unit_data.md), [Follow-up resource fixes](../../references/HeavyMach/docs/reviews/new-unit-resource-hotfix-20261109.md), [Validation scope](../../references/HeavyMach/docs/public/validation.md).

## HeavyMach 2

HeavyMach 2 connects movement and combat in a 2D world with equipment, shops, bases, portals, missions, and rewards. We checked GameSession’s enterField/acceptMission/claimMission/equip/save methods and the shared core’s build registration. The shared core also handles UI layout, input, and part rendering for Apple, Android, web, and Tauri.

Consult this project first when a new request includes exploration, equipment assembly, inventory, or mission state. The mapping between standard and HD assets, the separation of display size from game coordinates, save/load round trips, and recovery code also provide evidence for review. This work does not establish that the project implemented location-based services or a server-side quest system.

The per-feature evidence lists the remaining verification for all attack branches, BOT acquisition and return, entry to and exit from some facilities, and extended runs on devices. Shared-code checks and full parity with the original require separate verification.

Evidence — [Architecture](../../references/HeavyMach2/docs/public/architecture.md), [GameSession](../../references/HeavyMach2/Sources/Core/Session/GameSession.cpp), [Per-feature evidence](../../references/HeavyMach2/docs/feature-verification.md), [Design and assets](../../references/HeavyMach2/docs/design-and-asset-rules.md), [Save checks](../../references/HeavyMach2/tests/SaveTests.cpp).

## MachDefense

MachDefense covers unit production, deployment, combat, upgrades, and mission progression on a 2D battlefield. We checked the shared core and audio module, the platform hosts, and GameSession’s tick/touch/scrollProduction/setActive/resize methods. Later changes on main include crossfire lock-on and enemy airstrikes.

Use it as a reference for the architecture and validation of a new game that needs multiple units, defense, production queues, a HUD, and resource spending. The v0.8.6 docs record separate verification scopes for web updates and offline behavior, and for startup and builds on each platform. Airstrikes across all stages and screen readability still need testing.

The default checkout’s “Android not implemented” statement is outdated as a description of the current product. Base the comparison on the docs on main, the source code, and the build registration.

Evidence — [Architecture](../../references/MachDefense/docs/public/architecture.md), [GameSession](../../references/MachDefense/Sources/Core/Session/GameSession.cpp), [Status](../../references/MachDefense/docs/current-status.md), [TODO](../../references/MachDefense/docs/usability-todo.md), [Examples of errors in new unit art](../../references/MachDefense/docs/evidence/new-unit-art-errors-20261108.md).

## Unity

The Unity project provides a production foundation for 3D units, terrain, materials, and lighting in a fixed side-scrolling combat view. The evidence covers that setup and does not establish completion of a full 3D game with a free camera. The production rules and current asset list are still available. The pipeline runs from Blender source files through UV/PBR baking and Unity GUIDs, materials, and catalogs to use in Campaign.

The project retains historical records for combat, campaigns, bosses, saves, and mobile runs. The docs at the latest recovery commit state that the graphics fell short of their targets and that work on some unit proportions and assets remained unfinished. In the October recovery check, 768 of 800 checks passed and 32 failed. We did not rerun those checks for this survey.

Earlier research recorded that the checkout at the time lacked 213 bake outputs and that the hashes of the retained copies matched. The checkout has since been removed. The presence of Git objects alone cannot establish that LFS assets and bake inputs can be fully restored. If a new request requires Unity, use this evidence to verify those assets and rerun a minimal scene first.

Evidence — [Current work record](../../references/Unity/docs/current-work.md), [Art production pipeline](../../references/Unity/docs/art-production.md), [Asset list](../../references/Unity/art/production/current.json), [Recovery and remaining failures](../../references/Unity/HANDOVER-FIRST-FUNCTIONAL-CHANGE.md).

## GameDevResearch

| Material | Demonstrated capabilities and observations | Open work and limitations |
|---|---|---|
| harbor-scene | In-house fishing boat generation in Blender, GLB, and a Three.js scene with autopilot, stop, reset, and switching to manual control. The type check and 4 behavior checks passed in this survey | Small setup scene. It does not establish a complete game, a detailed fishing boat, or mobile performance |
| OPEN CRAB | Analysis of deployed code, models, water, canyons, crew, seagulls, and post-processing, plus an earlier run | Analysis of an external example. The creator’s time investment and AI’s contribution remain unverified. Our own recreation remains incomplete |
| Dedicated fishing boat plan | Design for switching between the original and in-house versions and comparing materials, nodes, time, and fixed camera views | No boat-study implementation directory. The first dedicated viewer is still a TODO |
| Sakura Crossing | Research on reusable buildings, props, materials, and placement, plus fixed cameras and time controls. An earlier build and its first screen were checked | Movement input remains unverified. The record notes a faulty color correction toggle, material warnings, and missing cleanup on exit |
| Unity and web production comparison | Comparison of UVs, Boolean operations, how outputs are connected, in-game scale issues, and technical alternatives | Historical observations. They provide no guarantee about schedules or productivity figures for a new game |
| Archived Candidate analysis | Registered as private research material for an experiment plan comparing sessions, examples, and models | The material does not establish a game implementation. The comparison experiments have not run. We did not copy the original text into this folder |

Evidence — [Readiness check](../../references/GameDevResearch/docs/readiness.md), [harbor-scene source](../../references/GameDevResearch/prototypes/harbor-scene/src/main.ts), [Blender generation tool](../../references/GameDevResearch/tools/build_boat.py), [Follow-up observations on external examples](../../references/GameDevResearch/research/external-webgames-20261108/resumed-findings.md), [Sakura analysis](../../references/GameDevResearch/research/analysis/sakura-crossing-20261114.md).

The hub’s Builds, Media, Measurements, Recovery, and Toolchains directories store artifacts, evidence, and tools. prompt-engineering contains planning and work guidelines. We excluded these directories from the count of separately implemented games and verified production capabilities. Each game’s additional worktrees contain follow-up or unfinished work on the same product, and we kept them in the inventory. The survey did not audit all uncommitted code across every working copy.
