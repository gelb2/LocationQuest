# Review criteria for future game development feasibility requests

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/ASSESSMENT-GUIDE-20261202.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-02 · [LocationQuest PRD](../PRD.en.md)

This document prepares us to assess how to build games the user presents in the future. Do not ask for a new game design or choose an engine yet. Do not infer the genre, location services, or online features from the title alone.

## What to check when a request comes in

First, identify what players do and what happens as a result in the supplied descriptions, images, videos, and reference games. Summarize the core loop, viewpoint, how much appears on screen at once, art requirements, target devices, and save and networking requirements. If the materials already contain what you need to answer, do not ask for it again.

Compare presentation and implementation separately. 2D/3D concerns space, cameras, and collision. Pixel art, illustration, and low-poly art concern style and production methods. Three.js/Unity/C++ are implementation options. For example, fixed-view 3D and 2D frames rendered from 3D can both match the same reference image, but their production and runtime costs differ.

## Where to look for evidence first

| Requirement | Material to review first | Differences to check before deciding |
|---|---|---|
| 2D combat, firing, parts, and side-scrolling | HeavyMach | How gameplay values, maps, and coordinates are tied together, plus the directions and frames needed for new artwork |
| Exploration, equipment, shops, missions, and portals | HeavyMach2 | Whether the rules match and how much the screen layout and save model need to change |
| Unit production, deployment, defense, and combat with many units | MachDefense | Number of simultaneous units, pathfinding, target selection, and HUD complexity |
| 3D assets, materials, and a fixed game camera | Unity and Blender production materials | LFS, recovery of source assets and baked outputs, and quality at actual in-game scale |
| Web 3D scenes, brief exploration, and visual interactions | harbor-scene, Sakura, and OPEN CRAB research | What was implemented in-house versus used as an external reference, and how much work is needed to add a complete loop, touch controls, and saving |
| Pixel art style | Materials on assembling and displaying small sprites | A separate sample is needed for pixel rendering in the new style and for producing animations for each direction |
| Servers, multiplayer, location, maps, and external accounts | New research specific to the requirement | These materials contain no verified implementation evidence for these requirements |

Check the dates and commits of the materials first. Some repositories use different versions on main and in the default working directory, so keep old lists of unimplemented features separate from the latest deployment. Preserve the original text and write new assessments in a separate document.

## What to include in future answers

1. Start by stating what the current evidence supports and what needs further testing.
2. Compare only 2~3 options that fit the request. Explain how each meets the core requirements, what existing work it can build on, and what needs to be made from scratch.
3. Quantify the art workload. Count only the units, backgrounds, directions, animations, moving parts, and effects the game actually needs.
4. Propose a small test for the biggest uncertainty, or run it yourself if the request includes implementation. Use a representative screen to check visual requirements, one gameplay loop to check game rules, or the actual target device to check device requirements.
5. Do not invent figures for schedule, cost, or frame counts without measured evidence. The existence of an external demo does not prove that you can match its quality in the same amount of time.

Match the verification work to the scope of the request. Do not require a full build of every game or a shared checklist up front. When reusing an implementation from an existing project, check the relevant dependencies and trace where the game actually uses it. Do not report the preparation of these materials as completion of a new game implementation.
