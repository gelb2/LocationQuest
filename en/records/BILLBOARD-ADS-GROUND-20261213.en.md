# Ground-Level Billboards and Digital Screens on the Seoul Map

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/BILLBOARD-ADS-GROUND-20261213.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-13 · [LocationQuest PRD](../PRD.en.md) · [Aerial Ads and Seoul Ad Meshes](BILLBOARD-ADS-AERIAL-20261212.en.md)

User concept (2026-12-13): "Use existing billboards, or build new billboard and digital screen meshes from several mesh pieces, texture them, and attach them to maximize the impact of the ads." Ground-level billboards and digital screens were added to Namsan and Jongno–Gwanghwamun on the Seoul map. The rules were moved to the [ground-level billboard canonical spec](../SKY-ADS-CANON.en.md#ground-billboard-sites).

1. The enable conditions match those for aerial ads (use `ads=1` on the Seoul map or `ads` in the city settings). Gwangju and Seoul with ads disabled received zero ad files.
2. There are 374 placements. Namsan has 48 shelter ad faces and 5 wall-mounted screens. Jongno–Gwanghwamun has 248 shelter ad faces, 52 wall-mounted screens, and 21 rooftop screens. Existing locations (OpenStreetMap advertising structures and shelter ad boxes on the map) took priority. Sightline rules for intersections and major roads determined the remaining placements.
3. The displays were modeled as separate pieces for frames, housings, posts, brackets, trusses, maintenance platforms, ad panels, and screen pixel grids. An intermediary module supplies the ad assets. Digital screens and shelter ad boxes glow at night.
4. For each placement type, the camera was placed at its designated viewpoint. One impression was recorded for each of the five types using the same criteria as aerial ads (1.5% of the screen, 50% of the display visible, a 55° viewing angle, and 2 continuous seconds). Records stay within the browser tab.
5. Gangnam Station has 0 placements because the current Seoul map tiles (90 tiles, with a southern edge at latitude 37.5286) do not cover it. The same tool will generate placements when the tiles are added.

## Existing Billboard Locations

| Source | Location data | Data used |
| --- | --- | --- |
| Seoul Open Data Plaza [Outdoor Advertising Permits and Reports](https://data.seoul.go.kr/dataList/10705/S/2/datasetView.do) | None. It provides counts by district, and the file list is empty. | Unused |
| Public Data Portal [Outdoor Advertising File Dataset (15170716)](https://www.data.go.kr/data/15170716/fileData.do) | Down to the legal neighborhood (dong) | Unused |
| OpenStreetMap Seoul extract (2026-12-11) `advertising=*` | Point and area coordinates | Seoul has 19 entries (billboard 18, column 1). The Namsan and Jongno regions contain 1 column (Gwanghwamun `way/1215689843`, `message=neo_qled_8k`). On the map, this location falls inside a 37.8m-tall retail building, so the screen was attached to the wall facing the street. The street in front of the wall is narrow (9m of clear space), so the screen measures 5.4×3.04m. |
| Bus stop shelter ad boxes on the map | Map data | 48 faces in Namsan and 248 in Jongno–Gwanghwamun. 4 faces with a building directly in front were excluded. |

The 101 OpenStreetMap entries tagged `advertising=board` were guide signs or noticeboards and were excluded from ad placement. Placement rules generated new locations at intersections and along major roads without existing locations (56 wall-mounted screens and 21 rooftop screens). The 19 locations where a building blocked the view from the intersection to the wall were excluded.

## Mesh Pieces and Lighting

Each display is modeled with a frame, housing, posts, brackets, trusses, a maintenance platform, an ad panel, and a screen pixel grid. On each map tile, pieces that share a material are merged into one mesh. The [intermediary module](../../game-map/src/ads/catalog.js) supplies an asset for each slot (digital screen 16:9, billboard 2:1, shelter 0.61:1, advertising column 1:2). At night (when the streetlights turn on), emissive intensity rises from 0.55 to 1.5 for digital screens and from 0.12 to 0.9 for shelter ad boxes.

## Verification

The local build was opened in headless Chrome on a Mac (390×844, DPR 3, 4× CPU slowdown). The GPU measurement lock was acquired, and only impressions were measured. At the user's direction, frame performance was left unmeasured. The camera was placed at eye level at the viewpoints in the placement file (at the center of the intersection or in front of the display). For the rooftop screen, the camera was 70m in front of the display at a height of 20m. [Verification script](../../research/billboard-ad-poc/ground-check.mjs) · [Raw verification results](../../research/billboard-ad-poc/evidence/ground-check.json)

| Map | Ad files received | Ground-level ads |
| --- | ---: | --- |
| Gwangju | 0 | None |
| Seoul (ads disabled) | 0 | None |
| Seoul `ads=1` | 7 (ad module, 2 aerial model and asset files, placement file, 2 shelter and screen asset files) | 374 placements |

| Placement | Time of day | Continuous time meeting criteria | Screen coverage | Visible fraction | Angle |
| --- | --- | ---: | ---: | ---: | ---: |
| Jongno wall-mounted screen (intersection rule) | Day · Night | 2.06 s · 2.01 s | 2.42% | 64% | 45° |
| Gwanghwamun screen at an OpenStreetMap location | Day | 2.06 s | 26.1% | 95% | 4° |
| Jongno rooftop screen | Day | 2.06 s | 2.01% | 100% | 8° |
| Jongno shelter ad face | Day · Night | 2.07 s · 2.02 s | 4.36% | 82% | 5° |
| Namsan wall-mounted screen | Day | 2.10 s | 7.85% | 99% | 16° |

The continuous duration is the value recorded at the next 200ms check after the criteria had been met for 2 seconds. The wall-mounted screen was 64% visible because a traffic light at the intersection and a hanok roof blocked part of the display.

[Wall-mounted screen at night](../../research/billboard-ad-poc/evidence/ground-wall-screen-night.jpg) · [Rooftop screen](../../research/billboard-ad-poc/evidence/ground-roof-screen-day.jpg) · [Gwanghwamun screen and pixel grid](../../research/billboard-ad-poc/evidence/ground-osm-screen-day.jpg) · [Shelter ad face at night](../../research/billboard-ad-poc/evidence/ground-shelter-night.jpg)

The rendering used to evaluate visibility and the impression logging were extracted from the aerial ad code so ground-level billboards could share them. The same check ran for 75 seconds and observed 3 passes, recording 2 impressions (airship 2.17 s at 2.59%, banner 2.19 s at 2.2%). [Raw aerial ad verification results](../../research/billboard-ad-poc/evidence/sky-check-after-ground.json)

## Tests

Four tests were added to the [ad tests](../../game-map/src/ads.test.js). They cover the placement file (shelters and wall-mounted screens in each region, the OpenStreetMap location, and every placement on a map tile with a viewpoint in front of the display), screen spacing (80m for wall-mounted screens and 150m for rooftop screens) and the 16:9 aspect ratio, mesh composition (frames, housings, and posts/brackets/trusses by type, pixel grids only for digital screens, and panels only for shelters), and asset slots, nighttime lighting, and evaluation distances (82m for digital screens and 11.4m for shelters). All 110 `game-map` tests passed.
