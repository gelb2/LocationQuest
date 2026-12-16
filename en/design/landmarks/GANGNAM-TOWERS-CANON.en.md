# Canonical spec for high-rise components at Gangnam Station and Sinnonhyeon

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/GANGNAM-TOWERS-CANON.md)

[Canonical spec](../../CANONICAL.en.md#document-tiers) · [PRD LQ-05](../../PRD.en.md#first-trial-scope) · [Asset production](../ASSET-BUILD-CANON.en.md#real-building-exterior-to-do-list) · [Source data values and visual values](../TERRAIN-DATA-CANON.en.md#source-values-and-rendering-values) · [Three.js production and review](../../THREEJS-ART-PRODUCTION-CANON.en.md)

2026-12-13. This spec defines the dimensions, colors, and materials for the three Samsung Seocho complex buildings at the Gangnam Station intersection (Samsung Electronics Seocho Headquarters, Samsung Life Seocho Tower, and Samsung Fire & Marine Insurance Seocho Tower) and Kyobo Tower at Sinnonhyeon Station. The model code uses only the values in these tables. Update the tables first when changing a value. [Model](../../../game-map/src/world-real/gangnam/towers.js) · [Tests](../../../game-map/src/gangnam-towers.test.js)

The Integrated GIS Building Information dataset (AL_D010_11), the OpenStreetMap Seoul extract (2026-12-11), and the places list (`db/places/seoul/gangnam.json`) contain no building named Gangnam Square. Do not model it.

## References

| ID | Photo or data source | Date | License | Observations |
| --- | --- | --- | --- | --- |
| P01 | [Samsung headquarters](https://commons.wikimedia.org/wiki/File:Samsung_headquarters.jpg), Oskar Alexanderson | 2009-06-22 | CC BY-SA 2.0 | Three buildings seen from the west side of Gangnam-daero. Silver-gray glass, horizontal bands at each floor, offset stacked volumes, dark gaps between volumes, glass walls rising above the roof, and a thin eave |
| P02 | [Seoul Media Hub, “Seoul Streets Adorned with Works by World-Renowned Architects”](https://mediahub.seoul.go.kr/archives/839349), photo of Kyobo Tower | 2015-02 | Korea Open Government License Type 4 (use only in the comparison sheet) | Two towers seen from the southwest side of Gangnam-daero. Dark red brick, thin horizontal mortar joints, stepped vertical recesses with two turns at each corner, narrow vertical windows, glazing at the top, and an electronic display on the 1st floor |
| D01 | Integrated GIS Building Information 11650000083670 (Samsung Electronics Seocho Headquarters, 44 floors, 199.28m, 2008), 11650000123850 (same height) | 2026 version | Unrestricted use | Site footprint approximately 120×45m |
| D02 | GIS 11650000179380 (Samsung Life Seocho Tower, 34 floors, 149.82m, 2007), 11650000172220·11650000014280 (Samsung Fire & Marine Insurance Seocho Tower, 32 floors, 150m, 2007) | 2026 version | Unrestricted use | Footprints of both towers |
| D03 | GIS 11650000162140 (Kyobo Life Insurance Co., Ltd. Seocho Headquarters, 25 floors, 117.88m, 2003) | 2026 version | Unrestricted use | Combined footprint of both towers, 63×49m |
| D04 | OpenStreetMap building parts w304366173 (25.5 floors), w541900102 (25.5 floors), w541900101 (23 floors) | 2026-12-11 extract | ODbL | Footprints of Kyobo Tower's south and north towers and central glass volume |

In P01, the Samsung Electronics Seocho Headquarters tower spans 1,350 pixels from the eave (pixel 30) to the street (1380). Measured from the bottom, the dark gap on the left is at 0.36, and the volume on the right narrows at 0.82. The upward camera angle makes the lower portion appear larger, so place the gap at 0.34 and the setback at 0.84.

## Samsung Electronics Seocho Headquarters

Place the tower on the northern 58% of the D01 footprint and the low-rise glass wing on the southern 42% (the low glass building in front of and to the right of the tower in P01). Measure heights from the GIS base elevation.

| Component | Height (m) | Footprint | Color | Material | Basis |
| --- | --- | --- | --- | --- | --- |
| Base slab | −0.4 → 0.18 | 104% of footprint | `#8a8781` granite | Roughness .55 | Visual value |
| Low-rise glass wing | 0 → 27 | Southern 42% of footprint | Glass `#c5ccd1`, bands `#e8ecee` | Glass roughness .16, metalness .48 | P01 |
| Lower volume | 0 → 67.8 (0.34) | 100% of tower footprint | Glass `#c5ccd1` | 0.38m slab bands at every 4.5m floor interval, with two 0.07m horizontal bands in between. Vertical mullions are 0.04m wide, spaced 3m apart, and match the glass color (smooth glass surface) | P01 |
| Recess between volumes | 67.8 → 71.4 | 93% of tower footprint | `#7f888d` shaded glass | | P01 recessed floor between volumes |
| Middle volume | 71.4 → 167.4 (0.84) | 95%, offset 4.5m along the long axis | Same as lower volume | | P01 |
| Upper volume | 171.0 → 191.8 | 88%, offset 3m in the opposite direction | Same as lower volume | | P01 |
| Open crown | 191.8 → 199.28 | Around the upper volume, 0.45m thick | Glass `#c5ccd1` | Lower the roof to 191.8 | P01 |
| Eave | 198.9 → 199.6 | Projects 0.9m beyond the perimeter | `#e8ecee` | Metalness .7 | P01 |
| Lobby | 0 → 9.2 | 72% of west face | `#33434d` | Interior lighting at 0.5 at night | Visual value |
| Canopy | 9.3 → 9.9 | 60% of west face, 6.5m deep | `#c9ced2` | Metalness .7 | Visual value |
| Office lighting | Per floor | Two of every three floors | Glass color | 0.18 at night | Visual value |
| Ground-level grime | 0 → 9 | Entire footprint | Vertex color 62% → 100% | | Visual value |

## Samsung Life Seocho Tower · Samsung Fire & Marine Insurance Seocho Tower

| Component | Samsung Life (149.82m) | Samsung Fire & Marine Insurance (150m) | Color | Basis |
| --- | --- | --- | --- | --- |
| Lower volume | 0 → 0.30, 98%, −2m | 0 → 0.28, 98%, +2m | Glass `#bcc5cb`·`#bec7cd`, bands `#e2e7ea` | P01 lower recess on the right-hand tower |
| Recess | 3.6m, 93% | 3.6m, 93% | `#7a8489` shaded glass | P01 |
| Middle volume | → 0.72, 96%, +2.2m | → 0.70, 96%, −2.2m | Same | P01 projecting upper volume |
| Upper volume | → 1.0, 90%, −1.4m | → 1.0, 90%, +1.4m | Same | P01 |
| Crown | 4.5m | 4.5m | Glass, thin horizontal bands, vertical mullions that match the glass color | P01 |

Offsets run parallel to the longest wall of each footprint. The volume proportions and offset distances are visual values based on P01.

## Kyobo Tower

Use the three parts from D04 as provided. Use the combined D03 footprint only for the base slab.

| Component | Height (m) | Footprint | Color | Material | Basis |
| --- | --- | --- | --- | --- | --- |
| South and north towers | 0 → 117.88 | Four corners of each D04 footprint, with two 1.6m steps at each corner | Brick `#4f302b`, roof `#4a2a22` | Roughness .9 | P02, D03 height |
| Horizontal louver bands | 7 → 101.4, every 1.2m | Faces longer than 6m, 0.34m high, 0.24m deep | `#3f2621` | Roughness .9 | P02 closely spaced horizontal lines across the faces |
| Lower band | 0 → 6.4 | Projects 0.12m beyond the perimeter | `#3b2a26` | Roughness .55, metalness .05 | P02 |
| Vertical windows | 9 → 101.4 | At 36%·64% along the long faces, 0.8m wide | `#1d2427` | 0.22 at night | P02 |
| Top glazing | 101.4 → 117.88 (top 14%) | Both short faces, width = face width − 6.4m | `#3c5560`, `#202629` horizontal bars every 2.2m | 0.4 at night | P02 top glazing |
| Central glass volume | 0 → 106.3 (23/25.5) | D04 w541900101 | Glass `#4a6470`, `#25292b` horizontal bars every 4.6m, vertical mullions at 1.8m intervals, 2.2m-high interior lighting on each floor | 0.45 at night | D04, coordinator's assessment (only the brick faces appear black at night) |
| Base slab | −0.4 → 0.18 | 104% of D03 | `#7b7470` | | Visual value |

The space between the south and north towers is open outside the central volume (D04). The brick texture, depth of the stepped recesses, vertical window positions, and height of the top glazing are visual values based on P02.
