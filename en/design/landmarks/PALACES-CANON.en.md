# Palace and hanok landmark models

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/PALACES-CANON.md)

2026-12-27. Structure, dimensions and sources of the 56 dedicated models for Seoul's palaces and hanok landmarks. Where a hall has a description on the Korea Heritage Service portal, its bays, roof and brackets follow that text. Plans, terraces and roof sizes come from VWorld aerial photographs and building outlines, and ground levels from the map's elevation data.

## Models

Names are listed in the [palace model index](../../../game-map/src/world-real/factory/models/sights/index-palace.js). One model replaces one map building. Where two sources hold the same building, the [link file](../../../game-map/tools/factory/models/links/palace.json) lists the other number under `hide`. A hanok with its own model is not drawn again as an ordinary hanok.

Following the publication task of 2 January 2027, all 56 models are in the [map list](../../../game-map/tools/factory/models/links/palace.json). `not compared` in the model table means the photograph verdict is still open. Attached galleries and walls need photographic evidence of their own. Keep newly made models in the [queue](../../../game-map/tools/factory/models/links/palace-next.json).

## Red ochre and green

On 27 December 2026 we sampled matching surfaces in photographs and CPU renders of the halls. Each RGB triple gives the median of each channel over the sampled area. We used granite as the neutral reference at Buyongjeong and Injeongjeon. We assessed the shaded gable at Buyongjeong separately from the sunlit gables. The camera and sunlight remained fixed between renders. Photo keys refer to each building’s comparison record.

| Part | Previous base colour | New base colour |
| --- | --- | --- |
| Posts and door frames | `#7e3428`, gates `#80382a`, Myeongjeongjeon `#7d3a2b`, Buyongjeong `#8e392a` | `#794d44` |
| Gable boards | `#8c4030`, Myeongjeongjeon `#773d2c`, Buyongjeong `#9e3c31`, Yeonghwadang `#be5932` | `#794d44` |
| Lintels, brackets and rafters | `#3f7a68`, Injeongmun lintels `#436956`, brackets `#4b8a74`, rafters `#4a8571` | `#748567` |

| Photo | Part | Reference RGB | Render before | Render after |
| --- | --- | --- | --- | --- |
| `gjm:5` | Post | 191 123 97 | 151 39 23 | 145 75 58 |
| `k18362:0` | Post | 81 33 25 | 150 39 22 | 143 74 57 |
| `gjj:9` | Post | 191 114 75 | 156 42 24 | 150 79 61 |
| `sujj:5` | Post | 97 40 30 | 126 29 16 | 120 58 45 |
| `jkj:6` | Post | 147 71 48 | 142 35 20 | 135 68 53 |
| `injm:5` | Post | 192 126 107 | 152 40 23 | 145 76 58 |
| `gjj:9` | Gable | 144 62 51 | 140 41 23 | 117 57 44 |
| `sujj:5` | Gable | 123 67 61 | 159 51 29 | 136 69 53 |
| `ghr:6` | Gable | 151 94 80 | 163 53 30 | 140 72 55 |
| `byj:6` | Gable | 57 32 34 | 161 37 24 | 119 58 45 |
| `gjm:5` | Lintel | 93 106 77 | 54 136 106 | 133 150 105 |
| `injm:5` | Lintel | 155 160 130 | 51 101 71 | 119 137 94 |
| `jkj:6` | Lintel | 46 61 40 | 12 56 47 | 46 65 46 |
| `inj:3` | Lintel | 113 130 112 | 12 56 47 | 46 65 46 |
| `gjm:5` | Bracket | 75 84 62 | 58 84 70 | 59 84 70 |
| `jkj:6` | Bracket | 34 36 20 | 19 69 57 | 46 65 46 |
| `inj:3` | Bracket | 88 88 75 | 44 67 55 | 47 66 49 |
| `gjm:5` | Eaves | 76 81 57 | 53 82 67 | 61 82 67 |
| `jkj:6` | Eaves | 33 38 24 | 16 56 47 | 46 65 46 |
| `inj:3` | Eaves | 83 92 77 | 11 40 25 | 32 40 20 |

## Timber rails and stairs, door panels and lattice

Nine photographs show the wooden railings, stair risers, lower door panels and lattice of four buildings. We sampled the small inserts below the windows at Jagyeongjeon separately. The stone railings at Gyeonghoeru, the green handrails at Buyongjeong, the posts and the brackets retain their colours.

The table gives median RGB values from matching surfaces. In `gbg:0`, `gjj:13`, `byj:6` and `k55385:2` we scaled the channels so the median RGB values of the granite each equal their mean. The camera and light stayed fixed across each pair of renders. To account for differences in exposure, we also compared the ratios of the two smaller channel values to the largest.

| Part | Previous base colour | New base colour |
| --- | --- | --- |
| Gyeonghoeru rail base | `#8e4a36` | `#80554c` |
| Gyeonghoeru risers, bottom and top | `#9f4934` `#793627` | `#95655a` `#80574c` |
| Buyongjeong rails and supports | `#88372c` `#9c5034` | `#895f58` `#8c655b` |
| Geunjeongjeon panel, frame and lattice | `#4f7a66` `#5f8873` `#77a08b` | `#586260` `#476967` `#426665` |
| Buyongjeong panel, frame and lattice | `#406c56` `#346751` `#316b59` | `#5e7870` `#617d73` `#647f75` |
| Jagyeongjeon panel, frame and lattice | `#4f7a66` `#5e8365` `#77a08b` | `#647365` `#748971` `#788b79` |
| Jagyeongjeon sill insets | `#839d88` | `#787e69` |

| Photograph | Part | Reference RGB | Render before | Render after |
| --- | --- | --- | --- | --- |
| `ghr:8` | Balustrade | 143 79 65 | 161 64 35 | 144 80 63 |
| `ghr:8` | Stair risers | 161 92 75 | 161 51 26 | 158 94 74 |
| `gbg:0` | Balustrade | 156 97 94 | 170 71 39 | 154 88 69 |
| `gbg:0` | Stair risers | 192 95 71 | 165 53 28 | 162 97 76 |
| `ghr:9` | Balustrade | 134 92 78 | 79 25 14 | 67 33 29 |
| `ghr:9` | Stair risers | 60 49 47 | 62 15 7 | 62 33 29 |
| `ghr:6` | Balustrade | 201 151 119 | 160 65 36 | 146 81 64 |
| `ghr:6` | Stair risers | 100 84 78 | 67 24 14 | 68 36 29 |
| `byj:6` | Balustrade | 67 41 40 | 62 10 6 | 63 35 34 |
| `byj:6` | Lower door panel | 40 56 56 | 13 45 32 | 31 54 53 |
| `byj:6` | Lattice | 49 72 70 | 7 41 29 | 33 58 56 |
| `k55385:2` | Balustrade | 90 59 61 | 62 10 6 | 63 35 34 |
| `k55385:2` | Lower door panel | 31 92 90 | 13 45 32 | 31 54 53 |
| `k55385:2` | Lattice | 54 96 89 | 7 41 29 | 33 58 56 |
| `gjj:13` | Lower door panel | 38 55 61 | 21 56 45 | 27 37 40 |
| `gjj:13` | Lattice | 32 48 52 | 60 88 77 | 37 54 53 |
| `gjj:5` | Lower door panel | 61 71 68 | 51 101 76 | 62 72 69 |
| `gjj:5` | Lattice | 72 83 74 | 125 144 119 | 100 110 97 |
| `jkj:6` | Sill panel | 144 155 119 | 148 172 144 | 134 137 104 |
| `jkj:6` | Lattice | 154 181 151 | 97 144 98 | 129 151 115 |
| `jkj:6` | Shaded sill panel | 44 53 37 | 58 86 75 | 49 59 47 |
| `jkj:6` | Shaded lattice | 45 69 53 | 31 63 44 | 46 68 54 |

## Parts

The [palace parts file](../../../game-map/src/world-real/factory/models/sights/parts-palace.js) builds each hall from its values. Stone, tiles and plaster go to the wall mesh, timber and painted work to the parts mesh, so a model is always two meshes.

| Part | What it builds | Values |
| --- | --- | --- |
| `hall` `building` | A hall stacked storey by storey: columns, beams, brackets, eaves and roof | Bay widths, column height and radius, door, wall or opening per bay, bracket height and tiers, eave length, pitch and gable |
| `cloister` | A gabled gallery with stone facing at the ends and steps in its base | Corners and ground levels, half width, bay width, the bays on each side |
| `pavilion` | A square, hexagonal or octagonal pavilion | Number of sides, radius, railing and doors per floor |
| `terrace` `stairs` `balustrade` | Platforms and terraces, stone stairs and ramps, stone balustrades | Rectangle, top and bottom levels, post spacing |
| `doors` `railing` | Lattice, flower-lattice and plank doors with transoms, timber railings | Number of leaves, panel and transom heights |
| `plaque` | The name board | [Stroke data for the characters](../../../game-map/src/world-real/factory/models/sights/hanja-palace.js), writing direction |

Double eaves have round rafter ends below square flying rafters. Tile ribs run from the ridge to the eaves with matching horizontal coordinates across the gable seam. Thin end plates wrap the main ridge. The figures and dragon heads follow the slope of the hip ridges. Lower roofs have no main ridge.

Use the ornaments visible on each building. The file under `tools/factory/models/rounds/` with the model name records photo views, features used, missing views and changes after front, side and overhead comparisons. Where no survey is available, bay widths, column heights and ornament sizes are estimates from photographs and outlines.

The tables give the full width and depth seen from the front, including steps and bridges. Height runs from the map base elevation to the topmost ornament. The parts list records the tiled roof and the platform separately.

Multi-cluster brackets stack arms and tongues on and between the columns, one layer per tier. Wing brackets sit on the columns only. The far model replaces rafters, brackets and lattice with coloured faces.

## Name boards

Characters follow strokes on a grid. Horizontal boards read from right to left and vertical boards from top to bottom. A hall without a board is marked `-`.

## Sources and what is not confirmed

- Bays and roof confirmed in the Korea Heritage Service portal text: Geunjeongjeon, Geunjeongmun, Gyeonghoeru, Sajeongjeon, Sujeongjeon, Injeongmun, the men's quarters of Yeongyeongdang, Myeongjeongjeon, Myeongjeongmun and Heunghwamun. For Buyongjeong the text confirms the cross plan, double wing brackets and hip-and-gable roof, and for Hyangwonjeong the hexagonal roof and double eaves.
- Where the portal omits bay counts or brackets, the model follows the individual sources, photographs, roof width and outline.
- Roof figure counts confirmed in the Encyclopedia of Korean Culture entry [Japsang](https://encykorea.aks.ac.kr/Article/E0048208): Injeongjeon 9, Gyeonghoeru 11, Dongsipjagak 5. The [Gyeongbokgung guide](https://static.ebs.co.kr/images/bhp/study/html027/pdf/p19.pdf#page=10) lists seven each at Geunjeongjeon, Sajeongjeon, Gangnyeongjeon and Gyotaejeon. Other counts are model estimates.
- Model links lead to photo sources, views and corrections for each round. The last column lists missing views. Left and right are as seen from the front. Gallery views distinguish the courtyard from the outer wall.
- Tables 4–6 and 9 in a [survey of ondol rooms](https://www.kieae.kr/xml/35925/35925.pdf#page=4) give the count and opening sizes for fireboxes in the stone bases. The spacing and visible depth are estimates.
- Gallery footprints split at corners and steps so the courtyard stays clear. The Buyongjeong footprint connects the columns around the cross-shaped plan.

## Gyeongbokgung

Measured in one frame whose origin is the centre of Geunjeongjeon. The galleries step with the ground in short drops. The [gate and galleries](https://encykorea.aks.ac.kr/Article/E0002441) and [courtyard layout](https://dapsa.kr/blog/?p=4965) place Yungmullu and Ilhwamun in the east, Yungmuru and Wolhwamun in the west. The double galleries have windows with clipped corners. Gwanghwamun keeps its earlier model. The stairs at [Cheonchujeon](https://dh.aks.ac.kr/sillokwiki/index.php/%EC%B2%9C%EC%B6%94%EC%A0%84%28%E5%8D%83%E7%A7%8B%E6%AE%BF%29) align with the western central bay. [Yeonsaengjeon](https://dh.aks.ac.kr/sillokwiki/index.php/%EC%97%B0%EC%83%9D%EC%A0%84%28%E5%BB%B6%E7%94%9F%E6%AE%BF%29) and Gyeongseongjeon have different numbers of rooms to the north and south. [Eungjidang and Yeongildang](https://dh.aks.ac.kr/sillokwiki/index.php/%EC%97%B0%EA%B8%B8%EB%8B%B9%28%E5%BB%B6%E5%90%89%E5%A0%82%29) both have their main hall in the eastern two bays. [Hamwonjeon](https://dh.aks.ac.kr/sillokwiki/index.php/%ED%95%A8%EC%9B%90%EC%A0%84%28%E5%90%AB%E5%85%83%E6%AE%BF%29) has narrower outer bays than Heumgyeonggak. Aerial views determine the current locations.

In the galleries on both sides of Geunjeongjeon, the two roofs that meet at a corner share one base height, and the steps fall only on bay boundaries within a run (2027-01-03). At a step the higher roof projects 12 cm, one gable plate closes the space from the lower roof to the upper one, and a ridge caps it. Level outer corners carry a hip ridge. Where a dedicated model stands, the older walls recorded on the map around its terrace are not drawn. The [replaced-yard list](../../../game-map/tools/factory/run/replaced-yards.json) gives the IDs of the removed walls and paving. [Test](../../../game-map/src/palace-joints.test.js) · [Yard test](../../../game-map/src/palace-yards.test.js)

| Building | Model | Bays | Roof, eaves, brackets | Base, walls and doors | Roof figures | Name board | Size m (width x depth x height) | Triangles near / far | No photo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Geunjeongjeon | [`gb-geunjeongjeon`](../../../game-map/tools/factory/models/rounds/gb-geunjeongjeon.json) | 5 by 5 bays, 2 storeys | hip-and-gable, double eaves, multi-cluster brackets, ridge ≈ 23.6 m | Two terraces, stone rails with carved animals, one stair on each end and two on each side per tier, and ramps with phoenix reliefs. Flower-lattice doors with transoms | 7 | 勤政殿 | 58.3 x 61.2 x 26.6 | 19,794 / 1,452 | rear |
| Geunjeongmun | [`gb-geunjeongmun`](../../../game-map/tools/factory/models/rounds/gb-geunjeongmun.json) | 3 by 2 bays, 2 storeys | hipped, double eaves, multi-cluster brackets, ridge ≈ 8.6 m | Three front steps, phoenix relief on the ramp and haetae carvings on the curbs. Three open gates with two rows of fretwork, diagonal lattice above and masonry side walls | 7 | 勤政門 | 22.8 x 14.6 x 16.3 | 18,470 / 740 | – |
| West gallery of Geunjeongjeon with Yungmuru | [`gb-geunjeong-west`](../../../game-map/tools/factory/models/rounds/gb-geunjeong-west.json) | South and west galleries and Yungmuru | gable, single eaves, Single wing brackets | One course of long stones, stepped with the ground. Two aisles with round posts, a masonry outer wall and diagonal lattice windows with clipped corners | - | 月華門·隆武樓 | 62.8 x 267.7 x 7.4 | 20,182 / 1,670 | – |
| East gallery of Geunjeongjeon with Yungmullu | [`gb-geunjeong-east`](../../../game-map/tools/factory/models/rounds/gb-geunjeong-east.json) | South and east galleries and Yungmullu | gable, single eaves, Single wing brackets | One course of long stones, stepped with the ground. Two aisles with round posts, a masonry outer wall and diagonal lattice windows with clipped corners | - | 日華門·隆文樓 | 60.3 x 220 x 7.1 | 18,562 / 1,438 | – |
| Sajeongmun | `gb-sajeongmun` | 3 by 2 bays | gable, single eaves, Single wing brackets | Stone platform, stairs front and back. Three pairs of plank doors | - | 思政門 | 11.5 x 12.3 x 9.7 | 3,090 / 302 | Pending |
| Gyeonghoeru | [`gb-gyeonghoeru`](../../../game-map/tools/factory/models/rounds/gb-gyeonghoeru.json) | 7 by 5 bays, 2 storeys | hip-and-gable, double eaves, two-tier wing brackets, ridge ≈ 29.4 m | Square island in the pond, stone balustrade, three stone bridges to the east. 48 stone columns below (square outside, round inside), open upper floor with carved arches and a railing | 11 | 慶會樓 | 53.1 x 51 x 22.8 | 19,986 / 1,518 | rear |
| Sajeongjeon | `gb-sajeongjeon` | 5 by 3 bays | hip-and-gable, double eaves, multi-cluster brackets, ridge ≈ 16.4 m | Three courses of stone, round column bases and three front stairs. Lattice doors with transoms | 7 | 思政殿 | 26.2 x 20.6 x 14.9 | 8,066 / 522 | Pending |
| Cheonchujeon | `gb-cheonchujeon` | 6 by 4 bays | hip-and-gable with dragon heads and end tiles, double eaves, two-tier wing brackets, ridge ≈ 12.8 m | Stone platform with a front stair. Square posts, lattice doors and front veranda | - | - | 19.4 x 14.7 x 10.2 | 6,764 / 496 | Pending |
| Manchunjeon | `gb-manchunjeon` | 6 by 4 bays | hip-and-gable with end tiles, double eaves, two-tier wing brackets, ridge ≈ 13 m | Stone platform with a front stair. Square posts, lattice doors and front veranda | - | - | 19.4 x 14.7 x 10.1 | 6,572 / 490 | Pending |
| Hyangomun | `gb-hyangomun` | 3 by 2 bays | gable, double eaves, wing brackets | Stone platform with a front stair. Three pairs of plank doors | - | - | 13.1 x 9 x 8 | 2,418 / 300 | Pending |
| Gangnyeongjeon | [`gb-gangnyeongjeon`](../../../game-map/tools/factory/models/rounds/gb-gangnyeongjeon.json) | 11 by 5 bays | hip-and-gable without a main ridge, double eaves, two-tier wing brackets | Three flights across the front of the southern terrace and stairs on its east and west sides. Three open central bays with raised folding doors and three bays of lattice windows above sill panels on each side | 7 | 康寧殿 | 42.2 x 30.4 x 15.8 | 12,740 / 682 | left, right, rear |
| Yeonsaengjeon | `gb-yeonsaengjeon` | 7 by 4 bays. Two central hall bays between two room bays on the south and three on the north | hip-and-gable, double eaves, two-tier wing brackets, ridge ≈ 14.7 m | Stone platform with a front stair. Square posts, lattice doors and front veranda | 5 | - | 20.3 x 14.3 x 10.7 | 7,556 / 496 | Pending |
| Gyeongseongjeon | [`gb-gyeongseongjeon`](../../../game-map/tools/factory/models/rounds/gb-gyeongseongjeon.json) | 7 by 4 bays. Two central hall bays between two room bays on the south and three on the north | hip-and-gable, double eaves, two-tier wing brackets, ridge ≈ 14.435 m | Four steps on the east and two courses of long granite blocks. Square posts, lattice windows above sill panels and a porch across two bays | 5 | 慶成殿 | 22.2 x 14.4 x 10.4 | 8,964 / 526 | left, right, rear |
| Eungjidang | `gb-eungjidang` | 4 by 3 bays | hip-and-gable, double eaves, two-tier wing brackets, ridge ≈ 10.1 m | Stone platform with a front stair. Front veranda, lattice doors | - | - | 14.8 x 12 x 9.1 | 4,986 / 442 | Pending |
| Yeongildang | `gb-yeongildang` | 4 by 3 bays | hip-and-gable, double eaves, two-tier wing brackets, ridge ≈ 9.9 m | Stone platform with a front stair. Front veranda, lattice doors | - | - | 14.9 x 12 x 9.1 | 4,986 / 442 | Pending |
| Heumgyeonggak | `gb-heumgyeonggak` | 6 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets, ridge ≈ 14.4 m | Stone platform with a front stair. Square posts, lattice doors and front veranda | - | - | 21.3 x 15.3 x 10.7 | 7,168 / 486 | Pending |
| Hamwonjeon | `gb-hamwonjeon` | 6 by 4 bays | hip-and-gable, double eaves, Simplified wing brackets, ridge ≈ 13.8 m | Stone platform with a front stair. Front veranda, lattice doors | - | - | 20.7 x 15 x 10.7 | 7,274 / 486 | Pending |
| Gyotaejeon | `gb-gyotaejeon` | 9 by 4 bays | hip-and-gable without a main ridge, double eaves, two-tier wing brackets | Long stone blocks with three five-step flights in front and a central rear stair. Square posts and lattice doors. Verandas span all nine front bays and the middle three at the back | 7 | 交泰殿 | 33.8 x 19.2 x 11.7 | 8,796 / 530 | Pending |
| Galleries of Gyotaejeon and Yanguimun | `gb-gyotae-wings` | South, east and west galleries and Yanguimun | gable, single eaves, no brackets | Stone platform with a front stair. Lattice doors and plaster walls, six leaves at Yanguimun | - | - | 60.6 x 33 x 6.6 | 5,278 / 718 | Pending |
| Geonsungak | `gb-geonsungak` | L-shaped heated wing | gable, single eaves, no brackets | Stone platform with a front stair. Plaster and lattice doors | - | - | 16.9 x 13.1 x 6.3 | 1,100 / 166 | Pending |
| Sujeongjeon | [`gb-sujeongjeon`](../../../game-map/tools/factory/models/rounds/gb-sujeongjeon.json) | 10 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets, ridge ≈ 24.8 m | Five-course plinth and four-course terrace with three front and two side stairs. Four-leaf windows between square posts, doors in the two central bays and at both ends, diagonal transoms | 6 | 修政殿 | 32.9 x 28.7 x 12.7 | 13,330 / 622 | left, rear |
| Heungnyemun | `gb-heungnyemun` | 3 by 2 bays, 2 storeys | hipped, double eaves, multi-cluster brackets, ridge ≈ 8.8 m | Low base, stairs on both sides, a pair of phoenixes on the front ramp and haetae on the curbs. Three pairs of plank doors, masonry side walls | 7 | 興禮門 | 23.1 x 15.6 x 18.8 | 10,772 / 696 | Pending |
| West gallery of Heungnyemun | `gb-heungnye-west` | South and west galleries | gable, single eaves, no brackets | Stone platform with a front stair. Open walk inside, masonry wall outside | - | - | 50.8 x 62.9 x 6.8 | 2,286 / 196 | Pending |
| East gallery of Heungnyemun | `gb-heungnye-east` | South and east galleries | gable, single eaves, no brackets | Stone platform with a front stair. Open walk inside, masonry wall outside | - | - | 51.3 x 87.4 x 6.9 | 2,792 / 222 | Pending |
| Yuhwamun | `gb-yuhwamun` | 3 by 2 bays | hip-and-gable, double eaves, two-tier wing brackets, ridge ≈ 12.8 m | Stone platform with a front stair. Three pairs of plank doors | 5 | - | 20.6 x 14 x 11.7 | 5,944 / 466 | Pending |
| Gibyeolcheong | `gb-gibyeolcheong` | 3 by 2 bays | gable, double eaves, wing brackets | Stone platform with a front stair. Lattice doors in front, plaster elsewhere | - | - | 10.8 x 9.3 x 8.1 | 2,078 / 280 | Pending |
| Jagyeongjeon | [`gb-jagyeongjeon`](../../../game-map/tools/factory/models/rounds/gb-jagyeongjeon.json) | Main hall 10 by 4 bays, Bogandang 2 by 6, Cheongyeollu 1 by 2, Hyeopgyeongdang 6 by 2 | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Overhead folding doors in the central hall, lattice windows above low panels and a raised floor at Cheongyeollu | 4·3 | 慈慶殿·淸讌樓 | 49.8 x 34 x 10.4 | 19,864 / 1,663 | – |
| Galleries of Jagyeongjeon | [`gb-jagyeong-yard`](../../../game-map/tools/factory/models/rounds/gb-jagyeong-yard.json) | Three-sided gallery with two bays for Mansemun | gable, single eaves, no brackets | Stone platform with a front stair. Lattice windows and plank doors set in red panels, a west wall with floral designs, the Ten Symbols of Longevity Chimney and a side gate beside Cheongyeollu | - | - | 58.3 x 55.4 x 5.7 | 17,669 / 1,262 | outside |
| Hyangwonjeong | [`gb-hyangwonjeong`](../../../game-map/tools/factory/models/rounds/gb-hyangwonjeong.json) | One hexagonal bay, 2 storeys | hexagonal with a finial, double eaves, Single wing brackets on the upper floor | Round island, hexagonal base and Chwihyanggyo bridge on the north (32 x 1.65m). Hexagonal columns, fretwork windows and a straight lower rail below a projecting upper rail | - | - | 27.6 x 56.2 x 11.8 | 12,598 / 1,206 | rear |
| Jibokjae | `gb-jibokjae` | 5 by 4 bays, 2 storeys | gable with brick end walls and dragon-shaped ridge ornaments, double eaves, One outward bracket step in front, double wing brackets at the back | Terrace with stone rails, a dragon relief on the ramp and carved haetae on the curbs. Floral lattice doors in front, one circular and four semicircular rear windows, two-storey west passage | - | 集玉齋 | 29.8 x 21.1 x 13.6 | 9,470 / 844 | Pending |
| Parujeong | `gb-parujeong` | One octagonal bay, 2 storeys | octagonal with a finial, double eaves, two-tier wing brackets | Octagonal base, eight octagonal foundation stones and two timber floors. Glazed windows and carved trim along the upper rail and eaves | - | - | 9.8 x 9.8 x 11.6 | 6,222 / 944 | Pending |
| Hyeopgildang | `gb-hyeopgildang` | L plan with a five-bay hall and two rows of two bays at the rear | L-shaped hip-and-gable roof with white ridges and chwi-du, double eaves, Simplified wing brackets | Stone platform with a front stair. Lattice doors and plaster, front veranda | - | - | 17.2 x 18.3 x 9.5 | 7,698 / 664 | Pending |
| Sinmumun | `gb-sinmumun` | Pavilion 3 by 2 bays | hipped, double eaves, two-tier wing brackets, ridge ≈ 6.1 m | Stone base with a 4.59 m wide, 5.05 m high arch. Paired plank doors, a brick parapet and an open gate pavilion | 5 | 神武門 | 15.8 x 9.8 x 13.5 | 4,586 / 410 | Pending |
| Dongsipjagak | `gb-dongsipjagak` | 3 by 3 bays | pyramidal with a finial, double eaves, two-tier wing brackets | Square stone base with a brick parapet. Open on all sides, doors inside | 5 | - | 9.4 x 9.4 x 12.3 | 4,106 / 378 | Pending |

## Changdeokgung

Measured from the centre of the Injeongjeon outline. The main ridge of Injeongjeon bears [five plum blossoms](https://www.chosun.com/national/weekend/2025/01/11/6F3RDCN6NNCMFAMHYG4TGVG4GA/). The front of [Buyongjeong](https://digital.khs.go.kr/heri/heriDetail.do?ctptUid=13898859672811200593) faces east. The pond side has a higher railing and lattice based on 亞. A half bay extends each southern corner. Its roof follows the [restoration account](https://mobile.newsis.com/view/NISX20120924_0011470351). [Yeongyeongdang](https://waks.aks.ac.kr/rsh/dir/rview.aspx?dataID=AKS-2013-CKD-1240001_DIC%4000009796&rshID=AKS-2007-AEZ-3101) has a raised east bay and its inner quarters sit one bay farther back. [Yeonghwadang](https://dapsa.kr/blog/?p=1858) has verandas on both sides of its central hall.

| Building | Model | Bays | Roof, eaves, brackets | Base, walls and doors | Roof figures | Name board | Size m (width x depth x height) | Triangles near / far | No photo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Injeongjeon | [`cd-injeongjeon`](../../../game-map/tools/factory/models/rounds/cd-injeongjeon.json) | 5 by 4 bays, 2 storeys | hip-and-gable, double eaves, multi-cluster brackets, ridge ≈ 20.8 m | Two terraces with phoenix reliefs on both ramps and a bronze water basin at each front corner of the lower terrace. Ochre diagonal lattice, front and rear entrances in the central bay, low panels below the other windows | 9 | 仁政殿 | 39 x 44.1 x 23.6 | 19,036 / 1,090 | – |
| Injeongmun | [`cd-injeongmun`](../../../game-map/tools/factory/models/rounds/cd-injeongmun.json) | 3 by 2 bays | Hip-and-gable with three plum blossoms on the ridge, double eaves, multi-cluster brackets, ridge ≈ 13.1 m | Three central steps, five on each side, one to the rear and round post bases. Three pairs of open gates with seven fretwork openings, flanked by red plank walls | 5 | 仁政門 | 20.9 x 20.2 x 12.1 | 14,646 / 536 | left, right |
| West gallery of Injeongjeon | [`cd-injeong-west`](../../../game-map/tools/factory/models/rounds/cd-injeong-west.json) | 10 bays to the south, a double gallery of 19 bays to the west | gable, single eaves, Single wing brackets | One course of long stones. Open court side, brick plinth and red outer wall with plank doors | - | - | 42 x 77.3 x 7.7 | 5,224 / 442 | – |
| East gallery of Injeongjeon | [`cd-injeong-east`](../../../game-map/tools/factory/models/rounds/cd-injeong-east.json) | 10 bays to the south, double gallery of 18 bays to the east and covered passages by Seonjeongjeon | gable, single eaves, Single wing brackets | One course of long stones. Open court side, brick plinth and red outer wall with plank doors | - | - | 79.8 x 116.7 x 7.3 | 9,778 / 1,276 | – |
| Yeongyeongdang | [`cd-yeongyeongdang`](../../../game-map/tools/factory/models/rounds/cd-yeongyeongdang.json) | Men’s quarters 6 by 2 bays, inner quarters 6 by 1½ with two bays extending behind the front hall | hip-and-gable, single eaves, Round purlins in the men’s quarters, square purlins in the inner quarters | Stone platform. Patterned screens in the raised eastern bay, two open bays, a rear walkway and a plank door | - |  | 33 x 11.9 x 6.7 | 11,886 / 1,650 | – |
| Yeonghwadang | [`cd-yeonghwadang`](../../../game-map/tools/factory/models/rounds/cd-yeonghwadang.json) | 5 by 3 bays | hip-and-gable with small dragon heads on the descending ridges, double eaves, two-tier wing brackets | Two stone terraces with three front stairs and steps to the south. Two open bays, green lattice doors and curved brackets under the handrails | - | 暎花堂 | 16.5 x 13.5 x 7.1 | 13,026 / 738 | right |
| Buyongjeong | [`cd-buyongjeong`](../../../game-map/tools/factory/models/rounds/cd-buyongjeong.json) | 5 bays east, 4 along the side, 3 at the rear and half bays at the southwest and southeast | hip-and-gable, double eaves, two-tier wing brackets | Stone platform, two stone posts standing in the pond. Raised railing and 亞 lattice by the pond, banded lattices elsewhere | - | 芙蓉亭 | 10.5 x 10.5 x 8.4 | 9,280 / 1,536 | left, rear |

## Changgyeonggung

Myeongjeongjeon and Myeongjeongmun face east. The [double galleries](https://encykorea.aks.ac.kr/Article/E0018362) have single wing brackets.

| Building | Model | Bays | Roof, eaves, brackets | Base, walls and doors | Roof figures | Name board | Size m (width x depth x height) | Triangles near / far | No photo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Myeongjeongjeon | [`cg-myeongjeongjeon`](../../../game-map/tools/factory/models/rounds/cg-myeongjeongjeon.json) | 5 by 3 bays | hip-and-gable, double eaves, multi-cluster brackets, ridge ≈ 18.8 m | Two terraces with side stairs, a carved phoenix ramp and a pair of stone beasts on each front flight. Floral lattice in groups of two, three, four, three and two leaves, twelve brick courses under the end windows and a west passage | 5 | 明政殿 | 32 x 32.4 x 14.7 | 18,132 / 970 | right |
| Myeongjeongmun | [`cg-myeongjeongmun`](../../../game-map/tools/factory/models/rounds/cg-myeongjeongmun.json) | 3 by 2 bays | hip-and-gable, double eaves, multi-cluster brackets, ridge ≈ 13.2 m | Four stone courses and eight steps either side of the central path, with flagstones to the inner court. Three pairs of plank doors with lobed openings and red bars above | 5 | 明政門 | 19.7 x 18.7 x 12.2 | 7,924 / 482 | – |
| South gallery of Myeongjeongjeon | [`cg-myeongjeong-south`](../../../game-map/tools/factory/models/rounds/cg-myeongjeong-south.json) | Gallery south of Myeongjeongmun | gable, single eaves, Single wing brackets | Stone base and earthen floor stepping down with the court. Double gallery open to the court with red panels and a passage to the side garden | - | - | 59.3 x 140.5 x 9.4 | 15,754 / 906 | – |
| North gallery of Myeongjeongjeon | [`cg-myeongjeong-north`](../../../game-map/tools/factory/models/rounds/cg-myeongjeong-north.json) | Gallery north of Myeongjeongmun | gable, single eaves, Single wing brackets | Stone base and earthen floor stepping down with the court. Double gallery open to the court with red panels and a passage to the side garden | - | - | 44.7 x 158.5 x 9.5 | 16,664 / 926 | – |

## Deoksugung

[Junghwajeon and Junghwamun](https://encykorea.aks.ac.kr/Article/E0015366) share an axis. The 1915 [Deoksugung inventory](https://dh.aks.ac.kr/hanyang2/image/2021/cha/A/03/덕수궁원안%20번역%20및%20해제%20보고서_2017.pdf#page=66) gives the floor area, column diameters and window counts for the single-storey hall rebuilt after the fire. Bay widths and heights are estimates. The same inventory records six door leaves at Junghwamun, round columns 1.8 cheok across and four front steps spanning 44 cheok. The rear steps are estimates. Daehanmun faces east. The three rows of columns support exposed rafters in the middle bay and coffered ceilings at the sides. Entry 45 records the six door leaves and floor area. The terrace occupies the current site. Step counts and the spacing of the dragon heads are estimates. A four-bay wing extends north from the west end of Hamnyeongjeon. The hall and wing together match the recorded floor area of 103.69 pyeong. The side balconies are 98.5 cm deep. Step locations and door counts remain estimates. The galleries wrap around the north, east and south sides of the court. The roof of the south range continues across Chijungmun at the same height. From the west end of the south range a corridor runs 29.2 m west on three base levels. It replaces the spot that was drawn as three separate hanok boxes. Its wall bays and base heights are estimates (2027-01-03). Bay counts and window positions are estimates. Entry 4 gives a floor area of 36.884 pyeong and fourteen glazed transoms for Deokhongjeon. Panel doors remain where two passages met the hall. Only the front pair has glazed openings. Entries 115 and 116 give separate floor areas for Seogeodang. Its upper gables follow the [annals commentary](https://dh.aks.ac.kr/sillokwiki/index.php/석어당%28昔御堂%29) and the royal palaces guide. The ridges have no plaster or roof figures. Rear extension depth and sign colors are estimates. Jeukjodang has a raised room at the west end and three open bays east of center. A balustrade and steps stand between the rear extensions. The western passage belongs to this model only. Junmyeongdang has a four-bay northeastern wing and extensions to the west and north. A 16 cm offset aligns the raised room with the passage from Jeukjodang. The middle character of the sign is 眀. At Jeonggwanheon the [annotated annals](https://waks.aks.ac.kr/rsh/dir/rview.aspx?dataID=AKS-2013-CKD-1240001_DIC%4000008886&rshID=AKS-2013-CKD-1240001) describe open verandas on three sides and rooms at the rear. The railing motifs and window layout await comparison with photographs.

| Building | Model | Bays | Roof, eaves, brackets | Base, walls and doors | Roof figures | Name board | Size m (width x depth x height) | Triangles near / far | No photo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Junghwajeon | `ds-junghwajeon` | 5 by 4 bays | hip-and-gable, double eaves, multi-cluster brackets, ridge ≈ 22.7 m | Two terraces with stairs on all four sides, paired dragons on each front ramp and stone beasts alongside. Yellow diagonal latticework with transoms over eighteen bays | 10 | 中和殿 | 44.1 x 49.6 x 17.9 | 15,498 / 798 | Pending |
| Junghwamun | `ds-junghwamun` | 3 by 2 bays | hip-and-gable, double eaves, multi-cluster brackets, ridge ≈ 13.3 m | Three courses of stone and three flights of four steps with a paired dragon ramp and stone beasts at the centre. Three pairs of plank doors, cutouts and red staves along the middle row of columns | 7 | 中和門 | 21.9 x 14.9 x 13.6 | 15,278 / 472 | Pending |
| Daehanmun | `ds-daehanmun` | 3 by 2 bays | hipped, double eaves, multi-cluster brackets, ridge ≈ 9.9 m | An east terrace with two dragon heads on the street side. Three pairs of plank doors in the middle of three rows of round columns | 7 | 大漢門 | 23.2 x 19.3 x 12.7 | 13,634 / 394 | Pending |
| Hamnyeongjeon | `ds-hamnyeongjeon` | 9 by 4 bays | hip-and-gable, double eaves, Low wing brackets, ridge ≈ 26.18 m | Granite podium with furnace openings and front and rear steps. A recessed veranda, raised floors on both ends and lattice screens on all four sides | 5 | 咸寧殿 | 31.9 x 24.2 x 10.3 | 12,386 / 967 | Pending |
| Hamnyeongjeon galleries | `ds-hamnyeong-gallery` | North and east galleries and Chijungmun in the south range, with a corridor running west | gable, single eaves, no brackets | Stepped foundations and stone stairs inside and outside the court. Lattice doors facing the court, outer masonry walls and open central plank doors | - | - | 72 x 60 x 6.8 | 11,888 / 924 | Pending |
| Deokhongjeon | `ds-deokhongjeon` | 3 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets, ridge ≈ 10.92 m | Small front terrace with side steps and stairs without curbs to the northwest. Glazed lattice windows, diagonal transoms and three pairs of panel doors | 5 | 德弘殿 | 17.9 x 19.4 x 11.1 | 7,972 / 652 | Pending |
| Seogeodang | `ds-seogeodang` | 8 by 3 bays below and 6 by 1 above, 2 storeys | Hipped skirt roof and upper hip-and-gable roof, double eaves, Lower single wing brackets and plain upper purlins, ridge ≈ 16.81 m | Two stone stairs at the open veranda bays. Recessed lattice doors in front and a square grid at the rear extension | - | 昔御堂·昔御堂 | 25.7 x 14.1 x 12.2 | 12,918 / 970 | Pending |
| Jeukjodang | `ds-jeukjodang` | 7 by 3 bays | hip-and-gable, double eaves, Single wing brackets, ridge ≈ 16.246 m | Three front stairs, rear steps and a stepped western foundation. Three open bays before the hall, rear extensions and balcony, two bays linking west | - | 卽阼堂 | 25 x 13.6 x 8.6 | 8,516 / 962 | Pending |
| Junmyeongdang | `ds-junmyeongdang` | 6 by 4 bays with four more in the northeast wing | hip-and-gable, double eaves, Single wing brackets, ridge ≈ 16.35 m | Four broad front steps and a stepped foundation at the east end. Vertical lattices with diagonal transoms, paired muntins in the heated rooms and a raised east room | - | 浚眀堂 | 21.9 x 18.3 x 8.6 | 9,864 / 900 | Pending |
| Jeonggwanheon | `ds-jeonggwanheon` | 7 by 5 bays | Hip-and-gable roof with veranda roofs on three sides, Pierced brackets with vases and foliage, Western column capitals, ridge ≈ 10.25 m | Stone steps on all four sides and a veranda floor. Thick round columns around the hall and brick rooms at the rear | - | - | 24.1 x 17.8 x 8.4 | 9,678 / 1,060 | Pending |

## Gyeonghuigung

Heunghwamun stands at its present place west of the Seoul Museum of History.

| Building | Model | Bays | Roof, eaves, brackets | Base, walls and doors | Roof figures | Name board | Size m (width x depth x height) | Triangles near / far | No photo |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Heunghwamun | [`kh-heunghwamun`](../../../game-map/tools/factory/models/rounds/kh-heunghwamun.json) | 3 by 2 bays | hipped, double eaves, multi-cluster brackets, ridge ≈ 7.8 m | Three front steps and one rear step, with four stone blocks at each entrance. Three pairs of open gates and red panel walls with a lighter top half | 7 | 興化門 | 20.4 x 18.5 x 11.9 | 12,168 / 432 | left |
