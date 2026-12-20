# Game Planning Canonical Spec

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../design/GAME-PLANNING-CANON.md)

[Canonical spec](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md)

2026-12-20 · The user set this order based on feedback from a game company employee. Follow it when planning a new game, game mode, or way to play in LocationQuest.

**Work in the order illustration → planning → development.** Look at pictures first and imagine the play from them. Do not start from a written plan or code.

## Order

| Step | What to do | When to move on |
| --- | --- | --- |
| 1. Rough idea | Think of the style and play only roughly. Do not set rules, numbers, or screen layouts | A few lines are ready to hand to the artist |
| 2. Concept art | Ask a concept artist for several different pieces of concept art. They should differ in mood, viewpoint, main character, and setting, not only in color | Several pictures are ready to compare side by side |
| 3. Planning from the pictures | For each picture, imagine what to do and how to play there. Write the play next to the picture. Planning starts here | Each picture has its play written down |
| 4. Choosing a draft | Choose a draft that is both appealing and possible to build. If only one is true, do not choose it | One draft and the reason for choosing it are written down |
| 5. Prototype | If needed, prototype backgrounds, units, and other parts and see them move. Start with what a picture alone cannot prove | The uncertain parts run on screen. If they do not, return to step 4 |
| 6. MVP outline | Work out the overall structure and flow of one full round. Write how it starts, what the player does, how it ends, and how to play again | One round can be followed in words from start to finish |
| 7. Main development | Build the MVP first. Add detailed numbers and content after one round runs | |

Do not start main development before the earlier steps are done. Step 5 prototypes are for checking, so do not put them into the main code as they are.

## Scope

- **New plans.** Use this order for new game modes, battle rules, mission play, and sets of units and backgrounds.
- **Existing work.** Keep the Gwangju and Seoul maps, the courses, the battle on the Gwangju map, and the original draft as they are. Do not delete or rebuild them because of this document.
- **Changes.** For bug fixes, performance, and improvements to a settled plan, follow the [order of changes](../../PRD.md#문서-권한과-변경-순서) instead of returning to step 1.

Maps and buildings are made from real data. Concept art sets the style and play, and the look of real places follows the data in [Terrain Data and Renderer Handoff](TERRAIN-DATA-CANON.en.md). The minimum visual quality is in the [Visual Design Canonical Spec](../VISUAL-DESIGN-CANON.en.md).

## What to keep

Keep one record per plan in `records/`. Include the concept art received, the play imagined for each picture, the chosen draft and why, what the prototypes confirmed, and the flow of one MVP round. Keep the drafts that were not chosen.
