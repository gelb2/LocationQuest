---
name: build-locationquest-course
description: Use this skill to create a course in a new area or change places in an existing LocationQuest course. Find candidates in public source data, select places, create the course file (db/places), success-screen stories, and course map images, then check them against the original sources. build-locationquest-region handles map regions, photo spots, and place images. register-locationquest-course handles registration in the production database.
---


# Build a course from public data

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · English translation · [한국어 원문](../../../../.agents/skills/build-locationquest-course/SKILL.md)

[Guide](../../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD LQ-02](../../../PRD.en.md#first-trial-scope) · Rules: [Course policy](../../../QUEST-COURSE-CANON.en.md#course-policy) · [Place data sources](../../../PLACE-DATA-CANON.en.md#sources-for-places-created-from-public-data) · Data and results: [Place and course data and how they were built](../../../db/places/README.en.md)

The canonical spec defines the rules for the 15m limit between the two sources, facility exclusions, the proportion of transit stops, photo spots, distance, time limits, and stories. Follow the steps below in order. After completing this skill, use [Build map data](../build-locationquest-region/SKILL.en.md) to create the map region, photo spots, and place images. `<폴더>` is `game-map/.terrain-cache/public-data/world2` under the base folder. If you omit it, the commands find that location automatically. If you work from another directory, pass an absolute path.

## 1. Verify the source data

```sh
python3 db/places/check_places.py <폴더> | grep '^파일'
```

- Check that every line says `같음` (match). For any `없음` (missing) entry, use the `get` column in [sources.csv](../../../../db/places/sources.csv) to download the file and save it in `<폴더>` under the same name.
- If the OpenStreetMap extract for the new area is missing, download `https://api.openstreetmap.org/api/0.6/map?bbox=<서>,<남>,<동>,<북>` to `<폴더>/osm/<구역>.osm`.
- If you use new source data, add a row to sources.csv and record its SHA-256. Do not use files from temporary directories.

## 2. Find candidates

```sh
python3 db/places/find_places.py <서> <남> <동> <북> <폴더>
```

From the rows marked `통과` (passed), pick a mix of place types, such as bridges, parks, libraries, cultural heritage sites, government offices, and village halls. Skip rows marked `제외` (excluded) or `확인 못함` (unverified). The command in step 4 selects transit stops, so leave them out here.

## 3. Record the places

- Add one row per selected place to [landmarks.csv](../../../../db/places/landmarks.csv). In `entrance`, describe what the photo should show and end with `…이 보이게` (with … visible). Choose coordinates from the original geometry using the photo spot rules. Set `record` to the original record number and `evidence` to the source and distance you verified in the candidate row.
- For a new course, create `db/places/<파일>.json` using the same structure as the existing files. Generate `program.id` and `course.runId` with `python3 -c 'from uuid import uuid5, NAMESPACE_URL as N; f="<파일>"; print(uuid5(N, f"locationquest/{f}.json/program"), uuid5(N, f"locationquest/{f}.json/run"))'` and leave `places` as an empty list.
- For a new course, add an entry to `COURSES` in `db/places/build_walks.py` with the file, center, radius, number of transit stops, and `"paths"` if the course includes walking paths.

## 4. Build the course files

```sh
python3 db/places/build_walks.py <폴더>
git diff --stat db/places
```

The command prints the place count, transit stop count, and distance for each course. Check that only the intended courses changed. If the build stops because the route uses the shoulder of a major road, change the places and rerun it.

## 5. Create stories and screen values

1. If you have verified a fact, add a row to [stories.csv](../../../../db/places/stories.csv) with the source key and evidence. In the evidence column, list keywords that appear exactly as written in both the story and the source, separated by `|`. Skip numbers and river or stream names. End statements attributed to the source with `~라고 합니다` (the source says that …). For a new source, add it to `SOURCES` in `build_notes.py` and list the source file in `sources.csv`.
2. `python3 db/places/build_notes.py`
3. Check that `python3 db/places/check_places.py <폴더>` exits with code 0. New places must show `통과` (passed), and new stories must show `확인` (verified). For any story marked `실패` (failed), revise it using words from the source or delete it.

## 6. Generate course map images

```sh
node db/places/build_boards.mjs <폴더>
node db/places/build_share.mjs
```

Open the new course map, thumbnail, and photo spot map to inspect them. `build_share.mjs` generates a link preview image at `public/share/<지도>.jpg` for each course. The course screen points to this file for its share image, so the link preview breaks if you omit it. The same command also rewrites the site-wide image (`public/share.jpg`) and icons. Revert any changes to those files and keep only the new course images. Steps 4 and 5 of [Build map data](../build-locationquest-region/SKILL.en.md) generate the 3D map's photo spot list (`shots.mjs`) and place images. Images for untouched courses should be absent from `git status`. For a new neighborhood, update both `REGIONS` in [build_city.py](../../../../db/places/build_city.py) and the [neighborhood stamp](../../../QUEST-COURSE-CANON.en.md#course-policy) list.

## 7. Verify the screens and registration

1. Open the new course in the local app using a disposable database. Capture and inspect the course map, mission text, and success-screen story.
2. Point the registration command at the disposable database and follow steps 2 through 4 of [Register a course](../register-locationquest-course/SKILL.en.md) (preview, save with `--publish`, and rerun) until all places show `kept` and the course's `outcome` is `existing`.
3. In the [follow-up record](../../../AUDIT-FOLLOWUP.en.md), record the counts of courses, places, and transit stops, which places you excluded and why, and what you could not verify. Add the course table to [Place and course data](../../../db/places/README.en.md#17-courses).
