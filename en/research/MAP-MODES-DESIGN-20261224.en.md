# Splitting the Shared Map from the Two Modes

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../research/MAP-MODES-DESIGN-20261224.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-24 · [LocationQuest PRD](../PRD.en.md) · [The shared map and the two modes](../WEB-ARCHITECTURE-CANON.en.md#the-shared-map-and-the-two-modes)

Exploration mode and game mode will sit separately on top of one map. Today three files, `map.js`, `tile-world.js`, and `explorer.js`, do the work of the map and of both modes. The map will offer openings, and each mode will plug its own parts into them. The screens, behavior, order of preparation, and performance stay the same.

## Context and Scope

Line numbers and counts are from commit `c24efd3aa`. The [structure check](../../verification/map-structure/check.mjs) counts imports from shared code into a mode; imports between the same two files count once.

| File | Lines | Mixed work |
| --- | --- | --- |
| [`world-real/map.js`](../../game-map/src/world-real/map.js) | 1,149 | Drawing the map, the flight over Seoul, preparing and entering battle, the armory, returning to exploration |
| [`world-real/tile-world.js`](../../game-map/src/world-real/tile-world.js) | 2,144 | Building and loading tiles, leaving out collapsed buildings, fetching the road ahead in battle |
| [`mapped/explorer.js`](https://github.com/gelb2/LocationQuest/blob/40cd8990d/game-map/src/mapped/explorer.js) | 978 | Switching modes, the region list, places, walking routes, the operation screen, resuming a battle |
| [`boot.js`](../../game-map/src/boot.js) | 158 | The first screen. It has buttons for both modes but does no work for either |

Imports from shared code into a mode fell from 10 to 7. Splitting out `battle/on-map/` removed the last six in `map.js` and the last one in `tile-world.js`. There are none between exploration and game mode. The exploration files still lie in `mapped/` and count as shared, so the number must remain 0 after they move to `explore/`.

## Goals and Non-goals

- **Goals.** No imports from shared code into a mode, none between the modes, and no function over 250 lines. `explorer.js` keeps only putting the two modes on the map, and `change-mode.js` alone chooses and switches modes.
- **Non-goals.** Screens, controls, what is prepared and in what order, resolution, and quality do not change. Defects found on the way are written in the [work record (Korean)](../../records/MAP-MODULES-20261224.md) and fixed in separate commits.

## Proposed Design

```mermaid
flowchart LR
  subgraph app[Entry files]
    E[explorer.js]
  end
  subgraph map[Shared map]
    M[world-real/map.js]
    T[world-real/tile-world.js]
    S[shared/]
  end
  subgraph explore[Exploration mode explore/]
    P[places]
    C[courses]
    W[walk]
  end
  subgraph game[Game mode battle/]
    O[on-map]
    G[on-page]
  end
  E --> M
  E --> P & C & W
  E --> O & G
  M --> T
  P & C & W --> S
  O & G --> S
```

Imports go only from the entry files to the modes and the map. No arrow leads from the map to battle.

### Openings

The map offers two openings. `explorer.js` plugs in the game mode's modules; without them the map runs with no battle.

| Opening | Where it is plugged in | What the map hands over | What the mode gives back |
| --- | --- | --- | --- |
| What stands in the scene, `mode` | `makeMappedWorld(…, { mode })` | Scene and renderer, ground height, preparation schedule, loading cover, camera handover | Camera and target, one step `step(now)`, light `light(profile)`, size `resize(w, h)`, work to prepare during the flight |
| When tiles open and close, `guest` | `buildTileWorld(…, { guest })` | Opened tiles, closed tiles, newly standing buildings and trees | Buildings not to rebuild, tiles to keep, the road ahead, spots people and cars must avoid |

- The map does not ask what was plugged in, only whether something was.
- The present [`battle/hooks.js`](../../game-map/src/battle/hooks.js) has the shape of `guest`. `battle/on-map/index.js` loads it and hands it to the map as an argument.
- Functions called every frame return objects created in advance.

### Where `map.js` Goes

| Lines | Work | Destination |
| --- | --- | --- |
| 44–72 | First picture, gathering lights | `world-real/map/first-picture.js` |
| 74–137, 296–312 | Creating the renderer and scene, route and place markers | The assembly left in `world-real/map.js`, `world-real/map/marks.js` |
| 97–106, 138–145, 223–234 | Battle models, start position, creating the battle | `battle/on-map/models.js`, `battle/on-map/spots.js`, `battle/on-map/session.js` |
| 163–199, 1068–1130 | Framing a place, moving the camera to a place or neighborhood | `world-real/map/places.js`, `world-real/map/view.js` |
| 238–256 | Opening the billboards | `world-real/map/billboards.js` |
| 313–425 | Building editor, measuring tools, testing a line of sight | `world-real/map/editor.js`, `world-real/map/bench.js`, `world-real/map/sight-line.js` |
| 200–221, 436–565 | Size, running and drawing frames, deciding whether to draw the next picture | `world-real/map/frames.js`, `world-real/map/picture.js`, `world-real/map/gate.js` |
| 566–598 | Light by time of day | `world-real/map/light.js` |
| 126–132, 599–675, 774–842, 898–943 | The flight over Seoul, the descent, preparation during the flight | `world-real/map/flight.js`, `world-real/map/flight-tiles.js`, `world-real/map/flight-entry.js`. The battle loaded along with the flight is in `battle/on-map/entry.js` |
| 676–773, 945–1013 | Warming up the battle, deployment, the view to return to | `battle/on-map/warm.js`, `battle/on-map/stage.js`, `battle/on-map/leave.js` |
| 843–897 | Operation preview, armory | `battle/on-map/index.js`, `battle/on-map/armory.js` |

### Where `explorer.js` Goes

| Lines | Work | Destination |
| --- | --- | --- |
| 26–60, 411–434 | Data credits, notice screen | `mapped/credits.js`, `mapped/overlay.js` |
| 89–101, 734–776 | Preparing and opening the operation screen | `battle/on-page/plan.js`, `battle/on-page/prefetch.js` |
| 114–139 | Deploy button, new sortie | `mapped/change-mode.js` |
| 148–170 | Saving the battle position | `battle/on-page/keeper.js`. `mapped/kept-battle.js` became `battle/on-page/kept.js` |
| 197–211 | Next place and course buttons | `explore/walk/next.js` |
| 215–299, 326–349 | Region list, neighborhood name, moving to a region | `explore/places/regions.js`, `explore/places/area.js` |
| 300–325, 350–354 | Fetching region data | `mapped/region-files.js` |
| 355–387 | Place buttons and selection | `explore/places/stops.js`, `explore/index.js` |
| 388–410 | Walking route | `explore/walk/guide.js`, `explore/walk/locate.js` |
| 435–702 | Opening the 2D and 3D maps, recovering lost graphics | `mapped/opening/index.js`, `mapped/opening/places.js`, `mapped/opening/lost.js` |
| 777–868 | Switching modes | `mapped/change-mode.js`. Setting up the battle is in `battle/on-page/stage.js` |
| 885–904 | Time button | `mapped/day-clock.js` |
| 905–978 | The choice on the first screen, going back | `mapped/change-mode.js` |

Sightseeing courses are new and go into `explore/courses/`. The course module does not receive the map object. It receives the ground height, functions that put up and remove objects, and a function that moves the camera.

The twelve modules `tile-world.js` splits into, and the owner of each variable, are in the [work record (Korean)](../../records/MAP-MODULES-20261224.md).

## Alternatives Considered

| Alternative | Why it was not chosen |
| --- | --- |
| A separate map file for each mode | Tile, camera, and light code would exist twice, and deploying from exploration would have to reopen the map |
| Passing the whole map object to the modes | The imports would go away, but both modes would change the map's state, which breaks the [owner of state](../WEB-ARCHITECTURE-CANON.en.md#layers-of-the-map-and-game-code) rule |
| Notifying only through events | Events cannot return the order in which preparation finishes or the values needed every frame |

## Order of Work

1. Create `shared/` and add the mode rule to the structure check. Done.
2. Record the calls `map.js` makes while opening, deploying, returning, starting a new sortie, and using the armory, before splitting it. Done. [Record](../../verification/map-page/record.mjs)
3. Add the openings to `tile-world.js` and `map.js` and move game mode to `battle/on-map/`. Done. No shared code imports a mode.
4. Record the behavior of `explorer.js`, then move game mode to `battle/on-page/` and exploration mode to `explore/`. Done. [Record](../../verification/explore-page/record.mjs)
5. Split the remaining map code as listed above until no long functions are left.

Each step checks that the recordings match, runs the full tests, and compares the size of the first bundle. The map and exploration recordings open a stand-in battle. The [battle opening test](../../game-map/src/battle-open.test.js) calls the real `openBattle` and deploys, returns to exploration, deploys again, and closes it. The first screen is opened in a browser. After steps 3 and 5, builds from before and after the split are measured in turn for first load, deployment, battle frames, and memory.
