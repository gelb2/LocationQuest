---
name: build-locationquest-region
description: Use this skill to build LocationQuest map data. Follow these steps in order and check the pass criteria for each one. Build the new course's map region by cutting it from terrain tiles or collecting data from the sources, check it in 2D and 3D, create the main subjects at photo spots and the location images for the success screen, measure performance, and deploy. build-locationquest-course handles course and place data, and render-locationquest-environments handles visual quality.
---


# Build LocationQuest map data

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../.agents/skills/build-locationquest-region/SKILL.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [PRD LQ-05](../../../PRD.en.md#first-trial-scope) · [Terrain data and renderer handoff](../../../design/TERRAIN-DATA-CANON.en.md) · [Graphics rendering](../../../design/GRAPHICS-RENDERING-CANON.en.md) · [Rendering strategy](../../../design/RENDERING-STRATEGY-CANON.en.md)

Follow this order: [Build the course](../build-locationquest-course/SKILL.en.md) (course and place data) → this skill (map data) → [Environment graphics](../render-locationquest-environments/SKILL.en.md) (visual quality). The canonical spec defines the rules and distinguishes data values from presentation values. This skill covers only the sequence, commands, and pass criteria. Run the scripts from `game-map/` with Python 3.13 and the [requirements](../../../../game-map/tools/geography/requirements.txt) installed. Set up the environment with the two lines in the [README](../../../game-map/README.en.md#regions). Keep source files in `game-map/.terrain-cache/` in the reference checkout and put newly downloaded files in a new folder alongside it.

Each region renders the area containing its photo spots (`bbox`) and the surrounding 800m in the same way. The collection catalog sets the surrounding distance in `reachM`. In [Collect region data](../../../../game-map/tools/geography/collect_region.py), `NEAR` limits certain facilities to within 330m of the boundary. The 60m margin loaded with the region is set by `KEEP` in [Build the scene](../../../../game-map/tools/geography/build_scene.py) and `keep` in [Region bounds](../../../../game-map/src/mapped/region-box.js). The two values must match.

> **User instruction (2026-12-13):** The region fails if you skip any of steps 1~7 or mark any of them “Not applicable.” Before starting 3D work, read and follow the applicable skill in `.agents/skills/threejs-*`. Per the user’s instruction, hold all step 6 performance measurements until 2026-12-15 00:50, then measure every region built in the meantime.

> **Minimum graphics quality (user instruction dated 2026-12-13, mandatory):** A Seoul region is complete only if it meets the quality of the Namsan 3D web map https://namsan-summit.bouncydell16.chatgpt.site/ (source and reference images in `.git/team/reference/astra-namsan/site/`). Use a side-by-side comparison sheet with matching views to check individual trees and seasonal colors in forests, dense blocks of small buildings in the city, stairs, railings, benches, flower beds, and paving patterns in plazas, groups of people, soft shadows and contact shading, and lighting changes by time of day. See [AGENTS](../../../AGENTS.en.md) for the rationale.

## 1. Set the boundaries

In `game-map/geodata/regions.json`, add `id`, `title`, `bbox` (west, south, east, and north longitude and latitude coordinates), and the places to show on the map (`featured`). If the course file is on the [pixel map backlog](../../../../game-map/src/pixel-courses.js), remove that line.

- Pass: All photo spots for the course are inside `bbox`. The region check in `npm test --workspace game-map` verifies this.
- Pass: The region's `bbox` does not overlap another region's `bbox`. The map opens the first region that contains a photo spot, so spots in an overlap go to the region listed first. The surrounding 800m margins may overlap.

## 2. Region data

There are two ways to build region data. If the course's places are on the Gwangju terrain tiles, cut the region from those tiles (2-A). Collect from the sources only when adding source data missing from the tiles or rebuilding an existing region from its sources (2-B). To rebuild the terrain tiles themselves, follow the build and memory rules in [Terrain tiles](../../../design/TERRAIN-DATA-CANON.en.md#terrain-tiles).

### 2-A. Cut from terrain tiles

```sh
node game-map/tools/geography/regions_from_tiles.mjs <코스 id>...
python3 game-map/tools/geography/build_courses.py
npm run check:map
```

`<코스 id>` is the course ID in the filename `db/places/walk-<코스 id>.json`. The tool sets `bbox` to a box that contains the course's places and a 200m margin, and uses the center of the box as the origin. It converts the features from tiles that lie entirely within the bounds plus an 800m margin to region coordinates. If a layer exceeds 1.9MB, it reduces the margin to 600m, then 400m. It includes streetlights and traffic signals only within 330m of the bounds. Each region can include up to four named parks, bridges, or buildings inside its bounds. The region itself contains the surrounding data, so the ring files consist of a manifest with no layers. Update `geodata/regions.json`, the region origin in the tile index, and the neighborhood names for the tile cells (`areas.json`) together. Record the region's command and scene hash in the [build record](../../../../game-map/geodata/builds.json) (`cut: "tiles"`, no source files). On 2026-12-07, this method was used to build regions for 13 new courses. [Tool](../../../../game-map/tools/geography/regions_from_tiles.mjs)

- Pass: `check:map` passes for every region. The tool reports `largest` at or below 1.9MB.
- Pass: In step 4, the new region opens without errors in both 3D and 2D.

### 2-B. Collect from sources

#### Obtain the source data

```sh
P=.terrain-cache/venv/bin/python
$P tools/geography/get_public_data.py <원자료 폴더> 15120692 15120688 15120865 15120746 15120737 15120728 15101144 15120724 15036910 15120742 15036928 15120686 15120858 15120863 15101132 15120850 15120729 15120739 15120690 15120708 15121143 15120820 15091505
$P tools/geography/collect_gis_buildings.py <AL_D010 압축을 푼 폴더> <원자료 폴더>/buildings.json.gz --bbox 127.11 37.26 127.49 37.53
$P tools/geography/collect_shops.py <15083033 ZIP> <원자료 폴더>/shops.json
```

The integrated GIS building dataset (AL_D010) requires a V-World login. If the archived copy is missing or the version has changed, ask the user to download it. The region collector looks only for `buildings.json.gz` in the raw data folder. If you extract a new file with wider bounds, put it in that folder under that name or link to it under that name.

- Pass: The reported SHA-256 hashes match `files` in the [build record](../../../../game-map/geodata/builds.json). If they differ, check the version and update the entries in `files` to reflect the new files.
- Pass: The rectangle formed by expanding `bbox` by 800m on all sides (about 0.0091° longitude and 0.0072° latitude) fits within the bounds of `buildings.json.gz`. The current archived copy covers longitude 127.11~127.49 and latitude 37.26~37.53. If the rectangle extends beyond those bounds, extract the data again with wider bounds and record the new file.

#### Scene data

```sh
$P tools/geography/collect_region.py <원자료 폴더> <구역> --day <오늘 날짜>
$P tools/geography/build_scene.py --fetch --catalog geodata/<구역>.json --output <새 폴더>/<구역>
cp -R <새 폴더>/<구역> public/data/<구역> && cp -R <새 폴더>/<구역>-ring public/rings/<구역>
$P tools/geography/record_build.py <구역> --raw <원자료 폴더> --day <오늘 날짜>
cd .. && npm run check:map && node verification/audit-map-features.mjs <구역> && npm test --workspace game-map
```

`build_scene.py` generates the region files (`<구역>`) and ring files (`<구역>-ring`) together. Replace both folders when you rebuild a region. During collection, do not run `git stash` or switch branches in the working directory. The catalog and extracts written during that time would be generated with different versions of the code.

When rebuilding an existing region, collect the data in a new folder outside the repository and compare the results with `cmp` and `diff -r`. Recollecting data for Gyeongancheon Stream with [Collect region data](../../../../game-map/tools/geography/collect_region.py) produces the differences below compared with the initial collection. The road boundaries for Gwangju-daero, the origin, and the places to display carry over from the previous collection catalog.

- OpenStreetMap contributor names, house names, and one business name that could be a person's name are omitted.
- Stream data (`streams`) is included so narrow streams follow the terrain.
- Major roads (such as `trunk`) are included in the road list.

- Pass: All three checks pass. The region check verifies that the combined compressed size of the region and ring is within the limit, that streams are below their banks, and that signs and houses have no names that could be personal names. The build record check also verifies the ring manifest hash.
- Pass: For a rebuild, the collection catalog, extracts, and scene files match the files in the repository. If they differ, determine whether an OSM update, a source version change, or a tool change caused the differences and record the cause in the [build record](../../../../game-map/geodata/builds.json) and [verification record](../../../evidence/verification.en.md).

### 2-C. Seoul ad locations (ads)

If the Seoul region list or a Seoul map tile changes, run `node game-map/tools/ads/ground-sites.mjs` from the repository root to regenerate the [ground-level billboard locations](../../../SKY-ADS-CANON.en.md#ground-billboard-sites) file. Run `npm test --workspace game-map` and make sure the ad tests pass.

## 3. 2D and 3D checks

```sh
npm run -s build:map
node game-map/tools/capture.mjs look <시트.jpg> '[["view=3d&region=<구역>"],["view=2d&region=<구역>"],["view=3d&region=<구역>&light=dusk"],["view=2d&region=<구역>&light=night"]]'
```

- Pass criteria: Inspect the sheet visually. The ground has no gaps, the water sits below the embankments, and buildings, bridges, and roads appear in the same locations in 2D and 3D. Buildings around the perimeter have exterior walls and roofs, and road surfaces and sidewalks are visible. Fog hides the edge of the rendered area. The 3D row shows p95 and the counts for draw calls, triangles, and textures.

## 4. Photo spot subjects

If `db/places` changes, regenerate the [place list](../../../../game-map/src/mapped/shots.json) with `node game-map/tools/shots.mjs`. For photo spots missing from the building data, add their footprints to the [manually listed buildings](../../../../game-map/src/mapped/halls.json). Follow [photo spot appearance](../../../design/GRAPHICS-RENDERING-CANON.en.md#how-photo-spots-look) for each subject’s shape and placement. Templates exist for stops, main entrances to public buildings, village halls, bridges, park facilities, city gates and historic buildings, and Gonjiam Rock and Gonjiam Station. Create templates first for local health posts, welfare centers, veterans halls, islands, waterfront parks, and pedestrian bridges. If the subject to photograph is missing from the place file, ask the product owner to add it.

```sh
node game-map/tools/capture.mjs look <시트.jpg> '[["view=3d&spot=<위도>,<경도>&name=x&still=1"]]'
```

- Pass criteria: From the arrival point, the subject specified by the mission appears in the center of the screen, and its name is readable. The verified and rendered values follow [source values and rendered values](../../../design/TERRAIN-DATA-CANON.en.md#source-values-and-rendering-values).

## 5. Place images

```sh
node game-map/tools/capture.mjs stills <새 폴더> '<그림 이름 정규식>'
python3 game-map/tools/geography/build_courses.py
```

If you leave lighting unspecified, the capture tool uses midday for images listed in `stills.day` in the [build record](../../../../game-map/geodata/builds.json) and morning for the rest. `build_courses.py` regenerates the web app’s `src/entities/quest/map-regions.ts` (region bounds) and `place-stills.ts` (place images). When work runs in parallel, the product owner owns both files, so list any changes in the final report.

- Pass criteria: In the contact sheet, the subject is out of shadow and fully visible. If a subject is in shadow or hidden by a wall, append `day` after the regular expression, recapture the image, and add its name to `stills.day`. Move only the selected images to `public/places`.
- Pass criteria: Every place in `db/places` has an image. If an image is missing, `build_courses.py` prints the place name and stops.

## 6. Performance measurement

```sh
node game-map/tools/capture.mjs phone 'region=<구역>' 'spot=<위도>,<경도>' 'desk:region=<구역>'
```

Measure the same view twice per version, alternating between the current and previous versions. For the previous version, copy its `public` directory and `game-map/tools/capture.mjs` into a new folder outside the repository and run the same command.

- Pass criteria: Under phone test conditions (390×844, scale 3, CPU at one quarter speed), load time is at most 3.5 seconds and downloads total at most 2.9MB. The p95 frame interval is close to 16.7ms both during the first 3.4 seconds (as the camera descends) and after 9.5 seconds. Record that the measurements used this Mac’s graphics chip.

## 7. Deployment

Record the measurements, regenerated outputs, and anything you could not verify in the [verification record](../../../evidence/verification.en.md). For parallel work, use the deployment commands in the [parallel work guide](../../team/BRIEF.en.md). Otherwise, follow [branch management](../../../BRANCH-MANAGEMENT.en.md).

- Pass criteria: All map, docs, and web checks in the deployment script pass.
- server (Seoul regions): When a region is added to `regions.json`, generate and deploy its place files with `python3 scripts/build-seoul-places.py game-map/.terrain-cache/seoul db/places/seoul`. The coordinator registers them in production with `vercel env run -e production -- node scripts/register-area-course.mjs db/places/seoul auto --publish`. [Register places only](../../../QUEST-COURSE-CANON.en.md#register-multiple-regions-at-once)
