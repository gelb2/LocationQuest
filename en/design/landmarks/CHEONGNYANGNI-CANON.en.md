# Cheongnyangni Zone Buildings Canonical Spec

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/CHEONGNYANGNI-CANON.md)

[Canonical Spec](../../CANONICAL.en.md#document-tiers) · [PRD LQ-05](../../PRD.en.md#first-trial-scope) · [Asset production](../ASSET-BUILD-CANON.en.md#model-layering-order) · [Data values and presentation values](../TERRAIN-DATA-CANON.en.md#source-values-and-rendering-values)

2026-12-20. The dimensions and correction values of the Kyung Hee Medical Center main building in Cheongnyangni are decided by comparing raw data. The same correction table is used when linking landmarks to map buildings and when handling redevelopment areas that have finished demolition. The correction values are in the [list of corrected values](../../../game-map/tools/factory/run/corrections.json). The 'verified and corrected values' step of `npm run factory -- run --zone <zone>` applies them to tiles with the [apply tool](../../../game-map/tools/factory/run/corrections.mjs), and the 'add to map' step applies them to building settings.

## Kyung Hee Medical Center Main Building

[Model](../../../game-map/src/world-real/factory/models/kyunghee-medical.js) · [Part table and placement](../../../game-map/tools/factory/models/json/kyunghee-medical.json)

On the map, the signs 'Kyung Hee Medical Center Main Building, West Building' were attached to a 5-story building west of the main building. The landmark roster wrote the integrated building information number 11230-23350 as `11230000023350`, but the correct number is `11230000233500`. The wrong number is the same as that of a 2-story restaurant in Cheongnyangni-dong, so the [number-linking tool](../../../game-map/tools/factory/landmarks/join_keys.py) could not correct it and moved on to the next candidate. On the main building's site stood an unnamed box building 16 stories high.

| Source | Floors | Height |
| --- | --- | --- |
| Seoul City building register title section, building name '의료원본관(27)' (Medical Center Main Building) | 16 above ground, 2 below | 65.5m |
| GIS integrated building information 11230-23350 (2026-12-06) | 16 | 65.5m |
| National Geographic Information Institute continuous digital map (2024) B0010000000RQOM03 | 16 | none |

The photo is [Kyung Hee University Medical Center (31935262825)](https://commons.wikimedia.org/wiki/File:Kyung_Hee_University_Medical_Center_(31935262825).jpg), Dushan Hanuska, 2016-12-28, CC BY-SA 2.0. It was the only photo showing the main building found in a Wikimedia Commons search. The side captured in the photo is the east front, and the floor plan was measured from VWorld aerial photos.

| Part | Model value | Basis |
| --- | --- | --- |
| Low body | 2 floors, height 8.6m, outline 35×92m | VWorld outline, 2 window rows in the photo |
| Ward tower | 11 ward floors, floor height 3.8m, length 41.6m, depth 24m | 11 window rows in the photo, width in the aerial photo |
| Bow-shaped east face | Length 29.6m, middle protrudes 3.4m | Aerial photo |
| Sign wall | Height 6.5m, top 58.6m | Photo |
| Rooftop structure | Top 65.5m | Register height; position and shadow in the aerial photo |
| Triangular stone panels | Height 2.6m, spacing 2.2m | Photo; size is a presentation value |
| West, north and south walls | Same floor division and finish as the east | Presentation values, since there are no photos |

Solving the camera with 10 reference points in the photo gives a mean error of 1.15% of the photo height. The box building's walls were gray metal panels, whereas the walls in the photo are cream-colored stucco.

## Lotte Castle SKY-L65 Low-Rise Retail

[Model](../../../game-map/src/world-real/factory/models/sky-l65-mall.js) · [Part table and placement](../../../game-map/tools/factory/models/json/sky-l65-mall.json) · [Map link list](../../../game-map/tools/factory/models/links/station.json)

It is 42 floors and 180.02m. The outline and floor count were read from the National Geographic Information Institute digital map 2024 B0010000000SK6WMC. This number is not in the map tiles, so the model is set up on the number `11230000139360` of the demolished Lotte Plaza. The outline is the model's footprint (`foot`). The 1-story building `11230000133020`, 81% of which lies inside the new model, is hidden along with it. Treating it as a demolished annex is the session's judgment.

## Buildings Standing Differently from the Data

These are nine buildings that a sample check of the Cheongnyangni zone found standing on the map although recorded as demolished. They were compared again against the building register, the closed and cancelled register, permits, district office notices and aerial photos. The four buildings that have only a street-view verdict and no demolition record in this data are left standing.

| Building | Before | Basis | Now |
| --- | --- | --- | --- |
| Jegi-dong 341, 11230-3858 | 2-story house | It is a house inside [Jegi District 4](#redevelopment-areas-with-demolition-completed) | Removed together with the district |
| Myeonmok-dong 168-2, 11260-26109 | 1 story, 33×3m | The register has no floor count or height, and the aerial photo shows only the sidewalk and flower bed in front of the Homeplus parking lot | Removed |
| Myeonmok-dong 145-23, 11260-20258 | 2-story house | Cancelled 2023-11-08. A 6-story, 18.8m multi-household house spanning 145-22, 23 and 24 was approved for use on 2024-09-10 | Replaced with the new building |
| Hwigyeong-dong 183-369, 11230-17203 | 2 stories | Cancelled 2016-12-08. A 3-story, 10.9m multi-unit house was approved for use on 2017-01-16 | Replaced with the new building |
| Imun-dong 264-319, 11230-17843 | 2-story house | Cancelled 2017-03-20. A 3-story, 9.0m multi-unit house was approved for use on 2017-08-09 | Replaced with the new building |
| Imun-dong 109-70, 11230-22401 | 1-story house | The register is still active and the aerial photo shows a red tiled roof matching the outline | Unchanged |
| Imun-dong 89-3, 11230-20611 | 2-story house | The register is still active and the aerial photo shows a flat roof with a railing | Unchanged |
| Imun-dong 86-117, 11230-24859 | 3 stories | The register is still active and the aerial photo shows a roof | Unchanged |
| Myeonmok-dong 410-28, 11260-17200 | 3 stories | The register is still active and the aerial photo shows a roof | Unchanged |

The three Imun-dong buildings are inside Imun District 4. The district has progressed to management and disposal plan approval on 2024-04-01, and the [district office history](https://www.ddm.go.kr/www/contents.do?key=964) has no demolition record.

Two more buildings were fixed along with the new Myeonmok-dong building. The 145-24 building (11260-13533) on the same site was also cancelled on 2023-11-08, so it was removed. The register of 145-22 had been wrongly attached to a digital map shape 50m away (B0010000000RNYJU1), and that building was returned to the 5 floors of the digital map. The outlines of the three newly erected buildings were measured from aerial photos and matched to the building area in the register. The facade type and color are presentation values.

Sangbong 1-dong Community Center (11260-14595) is 3 stories, but its register height was recorded as 130.0m, so it stood like a tower. The value had a shifted decimal point, so it is set up at 13.0m.

## Linking Landmarks

The full check uses the building layer currently in the map. When producing a zone, only the tiles made this time replace the candidates. Compare each tile's building file hash and size and its internal tile number. Reading a folder that rebuilt only previously failed tiles as the whole zone leaves out the remaining buildings.

Compare the building and door rosters again per zone with `node game-map/tools/factory/looks/city.mjs`. External search and paid calls are kept off. Distinguish missing coordinates and items outside the map, duplicates, failed real-object comparison and missing links. Per-zone results and unassigned landmarks are left in `seoul/factory/looks/reviews/city.json`. Dedicated models are separated from the automatic model comparison count. When writing per-zone models and exporting them to the map, read the originals again and reproduce the comparison results and models.

A landmark comparison record bundles zone, landmark number, building number, actual outline and height, original photo and source, rendered model and comparison picture, and per-item verdicts. For floor count, a valid VWorld value takes priority. If the comparison result differs or is missing, record that fact in the result and do not apply the wrong exterior. Items filled with values from the same complex, neighbors or type are not counted as values verified from the real object. A partial check is not used to approve a zone. [Landmark photo step](../../../game-map/tools/factory/looks/README.md)

Landmarks are divided into map zones by [position](../../../game-map/tools/factory/landmarks/zone-items.mjs), not by the zone name in the roster. The roster's namsan refers to the area around Dongdaemun Design Plaza. [Number linking](../../../game-map/tools/factory/landmarks/join_keys.py) corrects the roster's building numbers, and the [matching rules](../../../game-map/tools/factory/landmarks/linking.mjs) compare the name, use, floor count and distance of landmark and building. [Model placement](../../../game-map/tools/factory/landmarks/instances.mjs) attaches landmark models and signs only to buildings that pass these rules. The chosen links are compared once more one by one at the end, and if even one mismatched link remains, the 'landmark linking and models' step ends in failure.

| Landmark | Linking condition |
| --- | --- |
| A landmark with a name | Same as the building's name, or one contains the other. Because the distance is measured from the middle of the site, it looks up to 120m (schools 160m) if the names are the same and up to 80m if one contains the other |
| A landmark with only a type (government office, social welfare facility) | The building's name is that type and it is within 12m. If there is no name, the use must be that type and the positions must overlap |
| Building unit number (Bldg. 112, Bldg. A) | The building's unit number is the same |
| One building of a university or hospital | The register name is that institution and it is within 8m |
| A building without a name | The landmark's type matches the building's use and the positions overlap. The roster's building number was also linked by position, so the number alone does not link |

A facility inside a building with a different name (a gallery in an office building, a library in a community center) is not linked, because the whole building would be decorated as that facility. Buildings of unlinked landmarks stand with facades according to the data. Landmarks relinked on 2026-12-20 are in the [relink record](../../../records/LANDMARK-RELINK-20261220.md). For each landmark, the linked building and reason, or the reason for not linking, remain in `F/landmarks/models/links-<zone>.json`.

## Redevelopment Areas with Demolition Completed

If you write a district's blocks (EPSG:5186), the start and end dates of demolition and the source in `demolished` of the list of corrected values, the buildings, walls, streetlights, trees and alleys inside are removed and a construction site record is placed. Buildings approved for use later than the year demolition began, and buildings listed in `keep`, remain. Administrative boundaries and urban planning records are not removed.

| District | Demolition | Buildings removed | Basis |
| --- | --- | --- | --- |
| Jegi District 4 | Started 2025-01-06, completed 2026-02-27 | 225 | [Dongdaemun District Office project history](https://www.ddm.go.kr/www/contents.do?key=930), Seoul City urban planning project zones (OA-22712), VWorld aerial photos |

The district is two blocks separated by a road. The aerial photo was taken during demolition, so the east block is bare land and covered debris, and the west block still has empty houses. The demolition completion date in the district office history is later than the photo, so both blocks were cleared. The Seoul City district shape was moved 12m east and 7m south to match the walls in the aerial photo. On the site we draw ground mixed with broken concrete and brick, steel-sheet fencing and covered debris piles. The fence color, the number of piles and the site office are presentation values.

The same step also removes crosswalk surfaces over 1,000㎡. The outline in the raw data extended beyond the road and covered a whole block with white stripes.
