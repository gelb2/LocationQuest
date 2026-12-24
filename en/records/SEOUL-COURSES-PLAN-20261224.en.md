# Seoul Sightseeing Courses Implementation Plan

[기록](../../CANONICAL.md#문서-등급) · 2026-12-24 · [PRD](../../PRD.md#문서-권한과-변경-순서) · English translation · [한국어 원문](../../records/SEOUL-COURSES-PLAN-20261224.md) · [Course rules](../QUEST-COURSE-CANON.en.md#seoul-sightseeing-courses) · [Screen rules](../design/UI-CANON.en.md#seoul-sightseeing-course-screen)

User instruction, 2026-12-24: find public data and lay out sightseeing courses in Seoul, as in Gwangju, and show them in normal mode. Normal mode and game mode choose places by different rules, so keep them in separate modules.

**The Seoul exploration map shows 11 walking courses published by the districts. The courses list 69 places, or 66 when the three places on two courses are counted once.** The work covers viewing a course. It does not include missions, photo submission, or scores.

## Courses

| Course | District | Places | Distance | Time |
| --- | --- | --- | --- | --- |
| 정동 한바퀴 (Jeongdong Loop) | Jung-gu | 6 | 1,260m | 30 min |
| 종로 큰길과 인사동 (Jongno Avenue and Insadong) | Jongno-gu | 7 | 2,700m | 55 min |
| 북촌 계동과 원서동 (Bukchon: Gye-dong and Wonseo-dong) | Jongno-gu | 6 | 1,510m | 35 min |
| 익선동과 종묘 (Ikseon-dong and Jongmyo) | Jongno-gu | 7 | 1,990m | 45 min |
| 대학로와 낙산 (Daehangno and Naksan) | Jongno-gu | 7 | 1,900m | 45 min |
| 부암동 문학과 계곡 (Buam-dong literature and valley) | Jongno-gu | 5 | 2,580m | 50 min |
| 한양도성 남산구간 (Hanyangdoseong, Namsan section) | Jung-gu | 8 | 5,550m | 105 min |
| 장충단 호국의 길 (Jangchungdan patriots' path) | Jung-gu | 7 | 1,480m | 35 min |
| 명동 역사문화 (Myeongdong history and culture) | Jung-gu | 6 | 1,410m | 35 min |
| 용산 기념관과 박물관 (Yongsan memorial and museums) | Yongsan-gu | 4 | 4,110m | 75 min |
| 서대문 독립공원 (Seodaemun Independence Park) | Seodaemun-gu | 6 | 670m | 25 min |

Each place has two records in `evidence` in the [source list](../../game-map/geodata/cities/seoul/courses.json). Coordinates come from OpenStreetMap for 66 places, Seoul's cultural heritage status data for 2, and Seoul Future Heritage for 1. The number and name of the dataset used as the check are on the same line. Five streets, villages, and squares use the record of the district that published the course as the second record, with only the dataset number.

Places with only one record are listed in `left` for each course. Mapo-gu's `상사화 둘레길` (Sangsahwa Trail) is left out. The coordinates of the second records are 92m to 375m away, and three of the four exceed the 200m limit. The Songpa-gu and Gangbuk-gu courses had fewer than four places with two records.

## Data format

| File | Contents | How to change it |
| --- | --- | --- |
| `game-map/geodata/cities/seoul/courses.json` | `id`, `title`, `record` (dataset number, name, district, reference date, published order), `left`, `stops` (`name`, two `evidence` records, and `enter` or `via` when needed) | Edit by hand |
| `game-map/src/explore/courses/courses.json` | `id`, `title`, `by`, `date`, `stops` (`name`, `at`, `path`, `metres`) | Build with `node game-map/tools/courses/build.mjs` |

`enter` is the way in for a place that a wall or building would otherwise put on the wrong street. `via` holds points that lead around land closed to the public. The walk from the War Memorial to the National Museum goes around by Hangang-daero instead of using roads inside the former US base.

## Module boundaries

| File | Responsibility |
| --- | --- |
| `game-map/tools/courses/` | Finds walks in the map tiles. The screen does not call it |
| `game-map/src/explore/courses/catalog.js` | Reads the list and works out distance, time, and map coordinates |
| `game-map/src/explore/courses/session.js` | The only place that changes the open course and current place. It tells the map and the address |
| `game-map/src/explore/courses/visit.js` | Checks whether the screen may show courses, and opens the course in the address on first load and after going back or forward |
| `game-map/src/explore/courses/view.js`, `courses.css` | Button, list panel, and progress row |
| `game-map/src/explore/courses/index.js` | Connects the three with `mountCourses` |

This folder imports only its own files. The path builder does not call battle tools or code either. It does not call `battle/`, `game-mode/`, `mapped/explorer.js`, `boot.js`, `world-real/map.js`, or `tile-world.js`, and they do not call files in this folder. Only `explore/index.js`, the normal mode module, calls this folder's `index.js`. The map moves through functions passed in by the caller.

| Passed in | What it does |
| --- | --- |
| `stage`, `host` | Where the button and panel go, and where to read whether 2D or 3D is showing |
| `closePlaces()` | Closes the place list |
| `map.ready()` | Whether the Seoul 3D map can be moved |
| `map.point(latitude, longitude)` | Map coordinates |
| `map.show(places, middle)` | Changes the markers to the course's places and the player's position, and moves there. It clears the destination chosen before |
| `map.route(points)` | Draws the walk, or removes it when there is no value |
| `map.focus(place)` | Moves closer to a place |
| `map.height(x, z)` | Height for the walk and markers, provided by `map.js` |
| `map.back()` | Brings back the region's markers. It notes the camera position, changes the markers, and puts the camera back |

It returns `pick(number)`, `end()`, and `open`. Only the marker function given to the map calls `pick` first; the place list still calls `select` as it does today. The caller uses `end` when it changes region, a place is chosen from the place list, the map changes to 2D or battle, or the player goes back to another screen. Turning on the player's position keeps the course open. While `open` is true, the map does not draw a walk from the player's position to a destination.

This work does not edit `explorer.js`, `boot.js`, `map.js`, or `tile-world.js`. The connection goes into `explore/index.js` on `refactor/map-modes-1224`, the branch that splits `explorer.js`, and `map.js` gains `height`. Until that branch is merged, the button does not appear on the screen.

`battle/` decides where a battle starts and its waypoints. As today, a battle picks a start position near the place being viewed. It does not use course data. This work does not edit those files. Git compares `battle/`, `game-mode/`, and the start position data before and after the change, and the battle tests run before and after.

## Screen flow

1. When loading ends and Seoul 3D exploration opens, the `관광코스` (Courses) button appears below the place name.
2. The button opens the list panel. The player chooses by district, number of places, distance, and time.
3. The map moves to the first place and shows the yellow walk and numbered markers. Previous, the current place, next, and end take the place of the button.
4. Ending the course brings back the region's markers.

The walk and markers use the existing [route line](../../game-map/src/world-real/route-line.js) and [place markers](../../game-map/src/world-real/markers.js). Numbers are added with styles. There are no new pictures, shaders, or materials.

The position of the place being viewed is also kept in the address as `at`. Opening that address loads the map there during loading.

When map tiles at the new position arrive late, the height there is unknown at first. While a course is open, the module reads the heights again every second and updates the walk and markers only when they change.

## Size and first load

The built list is 35,732 bytes, or 9,289 bytes with gzip. It is part of the map code bundle and arrives during loading. With the module connected, code and styles in the build grew by 45,743 bytes, from 8,108,065 to 8,153,808. With gzip they grew by 14,208 bytes. The number of files stayed at 201.

Pressing a course button does not request a course file. Under PRD LQ-05 the map loads only the tiles around the camera, so moving to a course loads the tiles there, as changing regions does.

## Tests

| What to check | How |
| --- | --- |
| Two records per place, within 200m, and places left out | List test |
| Places are not on buildings or water, and the walks connect | Test that checks them again on the map tiles |
| The built list matches the source list and map tiles | Build the courses again and compare with the saved file |
| Module boundaries | Test that reads imports in both directions |
| Choosing, previous, next, end, address, and entering battle | State test with a stand-in map |
| Game mode unchanged | Git comparison of `battle/` and `game-mode/`, and battle tests before and after |
| Screen | Headless Chrome and WebKit pictures at desktop size, 746×420, and 755×297, checked by eye, including the open music player. The run also measures overlap and requests after a button is pressed |

## Steps

1. Source list, path builder, and their two tests.
2. State module and test, and the boundary test.
3. Screen and styles, photographed in a test build with the connecting lines inserted.
4. Send the connecting lines and the list of functions passed in to the lead session and the module split session. Run `npm run check:cheat -- --all-seoul` after they are added.
