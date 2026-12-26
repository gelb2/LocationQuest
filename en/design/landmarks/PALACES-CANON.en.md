# Palace and hanok landmark models

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/PALACES-CANON.md)

2026-12-27. Structure, dimensions and sources of the 46 dedicated models for Seoul's palaces and hanok landmarks. Where a hall has a description on the Korea Heritage Service portal, its bays, roof and brackets follow that text. Plans, terraces and roof sizes come from VWorld aerial photographs and building outlines, and ground levels from the map's elevation data.

## Models

Names are listed in the [palace model index](../../../game-map/src/world-real/factory/models/sights/index-palace.js). One model replaces one map building. Where two sources hold the same building, the [link file](../../../game-map/tools/factory/models/links/palace.json) lists the other number under `hide`. A hanok with its own model is not drawn again as an ordinary hanok.

## Parts

The [palace parts file](../../../game-map/src/world-real/factory/models/sights/parts-palace.js) builds each hall from its values. Stone, tiles and plaster go to the wall mesh, timber and painted work to the parts mesh, so a model is always two meshes.

| Part | What it builds | Values |
| --- | --- | --- |
| `hall` `building` | A hall stacked storey by storey: columns, beams, brackets, eaves and roof | Bay widths, column height and radius, door, wall or opening per bay, bracket height and tiers, eave length, pitch and gable |
| `cloister` | A gable-roofed gallery along a path | Corners and ground levels, half width, bay width, the bays on each side |
| `pavilion` | A square, hexagonal or octagonal pavilion | Number of sides, radius, railing and doors per floor |
| `terrace` `stairs` `balustrade` | Platforms and terraces, stone stairs and ramps, stone balustrades | Rectangle, top and bottom levels, post spacing |
| `doors` `railing` | Lattice, flower-lattice and plank doors with transoms, timber railings | Number of leaves, panel and transom heights |
| `plaque` | The name board | [Stroke data for the characters](../../../game-map/src/world-real/factory/models/sights/hanja-palace.js), writing direction |

Double eaves stand rafters and flying rafters one by one in two rows with coloured ends. Multi-cluster brackets stack arms and tongues on and between the columns, one layer per tier; wing brackets sit on the columns only. The far model replaces rafters, brackets and lattice with coloured faces.

## Name boards

Characters are drawn from stroke data on a grid and read from right to left. A hall without a board is marked `-`.

## Sources and what is not confirmed

- Bays and roof confirmed in the Korea Heritage Service portal text: Geunjeongjeon, Geunjeongmun, Gyeonghoeru, Sajeongjeon, Sujeongjeon, Injeongmun, the men's quarters of Yeongyeongdang, Myeongjeongjeon, Myeongjeongmun and Heunghwamun. For Buyongjeong the text confirms the cross plan, double wing brackets and hip-and-gable roof, and for Hyangwonjeong the hexagonal roof and double eaves.
- The text gives no bay count for the other halls. Their bays and brackets in the tables are model values fitted to the roof width in aerial photographs and to the building outline.
- Roof figure counts confirmed in the Encyclopedia of Korean Culture entry [Japsang](https://encykorea.aks.ac.kr/Article/E0048208): Injeongjeon 9, Gyeonghoeru 11, Dongsipjagak 5. The other counts are model values that are not confirmed.
- No photo for any hall: the front, sides and back have not been compared with photographs of the real building. Column height, the layout of walls and doors, paint colours, and the position, size and lettering of the name boards are model values that are not confirmed by photograph.
- The half bays added at the south-east and south-west of Buyongjeong are not built.

## Gyeongbokgung

Measured in one frame whose origin is the centre of Geunjeongjeon. The galleries step with the ground in drops of about half a metre. Gwanghwamun keeps its earlier model.

| Building | Model | Bays | Roof, eaves, brackets | Base, walls and doors | Roof figures | Name board | Size m (width x depth x height) | Triangles near / far |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Geunjeongjeon | `gb-geunjeongjeon` | 5 by 5 bays, 2 storeys | hip-and-gable, double eaves, multi-cluster brackets | Two-tier terrace with stone balustrades, stairs on four sides and a central ramp. Flower-lattice doors with transoms | 7 | 勤政殿 | 53.5 x 61.3 x 28.6 | 27,308 / 992 |
| Geunjeongmun | `gb-geunjeongmun` | 3 by 2 bays, 2 storeys | hipped, double eaves, multi-cluster brackets | Low platform, stairs and ramp front and back. Three pairs of plank doors, masonry side walls | 7 | 勤政門 | 22.2 x 15.4 x 18.7 | 11,214 / 766 |
| West gallery of Geunjeongjeon with Yungmullu | `gb-geunjeong-west` | South and west galleries and Yungmullu | gable, single eaves, no brackets | One course of long stones, stepped with the ground. Open walk inside, masonry wall with lattice windows outside | - | - | 60.6 x 266.3 x 7.4 | 13,672 / 328 |
| East gallery of Geunjeongjeon with Yungmuru | `gb-geunjeong-east` | South and east galleries and Yungmuru | gable, single eaves, no brackets | One course of long stones, stepped with the ground. Open walk inside, masonry wall with lattice windows outside | - | - | 59.1 x 219 x 7 | 11,461 / 244 |
| Sajeongmun | `gb-sajeongmun` | 3 by 2 bays | gable, double eaves, two-tier wing brackets | Stone platform, stairs front and back. Three pairs of plank doors | - | 思政門 | 11.5 x 12.6 x 9.7 | 2,086 / 282 |
| Gyeonghoeru | `gb-gyeonghoeru` | 7 by 5 bays, 2 storeys | hip-and-gable, double eaves, two-tier wing brackets | Square island in the pond, stone balustrade, three stone bridges to the east. 48 stone columns below (square outside, round inside), open upper floor with carved arches and a railing | 11 | 慶會樓 | 51.3 x 51 x 23.2 | 11,148 / 764 |
| Sajeongjeon | `gb-sajeongjeon` | 5 by 3 bays | hip-and-gable, double eaves, multi-cluster brackets | Stone platform with three front stairs. Lattice doors with transoms | 7 | 思政殿 | 26.5 x 20.3 x 14.8 | 9,758 / 474 |
| Cheonchujeon | `gb-cheonchujeon` | 6 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Front veranda, lattice doors | - | - | 21.1 x 15.7 x 10.9 | 7,262 / 478 |
| Manchunjeon | `gb-manchunjeon` | 6 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Front veranda, lattice doors | - | - | 21.1 x 15.7 x 10.9 | 7,262 / 478 |
| Hyangomun | `gb-hyangomun` | 3 by 2 bays | gable, double eaves, wing brackets | Stone platform with a front stair. Three pairs of plank doors | - | - | 13.1 x 9.1 x 8 | 1,962 / 282 |
| Gangnyeongjeon | `gb-gangnyeongjeon` | 11 by 5 bays | hip-and-gable without a main ridge, double eaves, two-tier wing brackets | Front terrace with three stairs. Three open middle bays, lattice doors elsewhere | 7 | 康寧殿 | 43.3 x 31 x 12.8 | 12,182 / 528 |
| Yeonsaengjeon | `gb-yeonsaengjeon` | 7 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Front veranda, lattice doors | 5 | - | 21.9 x 15.5 x 11 | 8,112 / 482 |
| Gyeongseongjeon | `gb-gyeongseongjeon` | 7 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Front veranda, lattice doors | 5 | - | 21.9 x 15.5 x 11 | 8,112 / 482 |
| Eungjidang | `gb-eungjidang` | 4 by 3 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Front veranda, lattice doors | - | - | 16.8 x 12.5 x 9.8 | 5,444 / 456 |
| Yeongildang | `gb-yeongildang` | 4 by 3 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Front veranda, lattice doors | - | - | 16.8 x 12.5 x 9.8 | 5,444 / 456 |
| Heumgyeonggak | `gb-heumgyeonggak` | 6 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Front veranda, lattice doors | - | - | 22.3 x 15.9 x 11 | 7,264 / 476 |
| Hamwonjeon | `gb-hamwonjeon` | 6 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Front veranda, lattice doors | - | - | 22.3 x 15.9 x 11 | 7,264 / 476 |
| Gyotaejeon | `gb-gyotaejeon` | 9 by 4 bays | hip-and-gable without a main ridge, double eaves, two-tier wing brackets | Stone platform with a front stair. Three open middle bays, lattice doors elsewhere | 5 | 交泰殿 | 34.1 x 18.9 x 11.8 | 9,954 / 486 |
| Galleries of Gyotaejeon and Yanguimun | `gb-gyotae-wings` | South, east and west galleries and Yanguimun | gable, single eaves, no brackets | Stone platform with a front stair. Plaster, lattice windows and doors, plank gate at Yanguimun | - | - | 60.5 x 31.8 x 6.6 | 5,302 / 188 |
| Geonsungak | `gb-geonsungak` | L-shaped heated wing | gable, single eaves, no brackets | Stone platform with a front stair. Plaster and lattice doors | - | - | 16.8 x 13 x 6.3 | 1,281 / 44 |
| Sujeongjeon | `gb-sujeongjeon` | 10 by 4 bays | hip-and-gable, double eaves, two-tier wing brackets | Wide front terrace, three front and two side stairs. Open front aisle, lattice doors behind | 5 | 修政殿 | 33.1 x 28.4 x 13 | 10,508 / 518 |
| Heungnyemun | `gb-heungnyemun` | 3 by 2 bays, 2 storeys | hipped, double eaves, multi-cluster brackets | Low platform, stairs and ramp front and back. Three pairs of plank doors, masonry side walls | 7 | 興禮門 | 23.3 x 15.5 x 19.3 | 11,420 / 766 |
| West gallery of Heungnyemun | `gb-heungnye-west` | South and west galleries | gable, single eaves, no brackets | Stone platform with a front stair. Open walk inside, masonry wall outside | - | - | 48.8 x 60.9 x 6.8 | 2,352 / 44 |
| East gallery of Heungnyemun | `gb-heungnye-east` | South and east galleries | gable, single eaves, no brackets | Stone platform with a front stair. Open walk inside, masonry wall outside | - | - | 48.5 x 87.4 x 6.9 | 2,956 / 44 |
| Yuhwamun | `gb-yuhwamun` | 3 by 2 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Three pairs of plank doors | 5 | - | 20.9 x 13.9 x 12 | 4,716 / 466 |
| Gibyeolcheong | `gb-gibyeolcheong` | 3 by 2 bays | gable, double eaves, wing brackets | Stone platform with a front stair. Lattice doors in front, plaster elsewhere | - | - | 10.4 x 9.2 x 8.1 | 2,162 / 292 |
| Jagyeongjeon | `gb-jagyeongjeon` | Main wing of 9 bays, a west rear wing, Cheongyeollu, and Hyeopgyeongdang of 6 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Lattice doors and plaster, raised floor and railing at Cheongyeollu | - | 慈慶殿 | 50.3 x 33 x 11.1 | 20,442 / 1,842 |
| Galleries of Jagyeongjeon | `gb-jagyeong-yard` | Three-sided gallery and its gate | gable, single eaves, no brackets | Stone platform with a front stair. Plaster and lattice windows, masonry outer wall, plank gate | - | - | 57.1 x 23.6 x 6.1 | 3,920 / 96 |
| Hyangwonjeong | `gb-hyangwonjeong` | One hexagonal bay, 2 storeys | hexagonal with a finial, double eaves, two-tier wing brackets | Round island, hexagonal platform, 32 m timber bridge to the north (Chwihyanggyo). Lattice doors and a railing on each floor | - | - | 27.6 x 55.6 x 13.3 | 7,396 / 1,090 |
| Jibokjae | `gb-jibokjae` | 5 by 4 bays, 2 storeys | gable with brick end walls, double eaves, multi-cluster brackets | Terrace with a stone balustrade, front stair and ramp. Flower-lattice doors in front, round windows in the side walls | - | 集玉齋 | 26.1 x 20.4 x 13.9 | 5,830 / 424 |
| Parujeong | `gb-parujeong` | One octagonal bay, 2 storeys | octagonal with a finial, double eaves, two-tier wing brackets | Eight stone posts. Lattice doors with transoms, railing | - | - | 9.8 x 9.8 x 11 | 4,132 / 730 |
| Hyeopgildang | `gb-hyeopgildang` | L-shaped, 6 bays in front | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with a front stair. Lattice doors and plaster, front veranda | - | - | 17.5 x 17.7 x 9 | 8,554 / 878 |
| Sinmumun | `gb-sinmumun` | Pavilion 3 by 2 bays | hipped, double eaves, two-tier wing brackets | Stone base with one arch. Brick parapet, open pavilion | 5 | 神武門 | 16 x 10 x 14.3 | 3,858 / 390 |
| Dongsipjagak | `gb-dongsipjagak` | 3 by 3 bays | pyramidal with a finial, double eaves, two-tier wing brackets | Square stone base with a brick parapet. Open on all sides, doors inside | 5 | - | 9.5 x 9.5 x 12.3 | 3,662 / 402 |

## Changdeokgung

Measured from the centre of the Injeongjeon outline. The garden buildings each have their own front bearing.

| Building | Model | Bays | Roof, eaves, brackets | Base, walls and doors | Roof figures | Name board | Size m (width x depth x height) | Triangles near / far |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Injeongjeon | `cd-injeongjeon` | 5 by 4 bays, 2 storeys | hip-and-gable, double eaves, multi-cluster brackets | Two-tier terrace without balustrade, central ramp. Ochre doors and windows | 9 | 仁政殿 | 39 x 43.6 x 23.5 | 21,924 / 932 |
| Injeongmun | `cd-injeongmun` | 3 by 2 bays | hip-and-gable, double eaves, multi-cluster brackets | Low platform, stairs front and back. Three pairs of plank doors, masonry side walls | 5 | 仁政門 | 20.8 x 14 x 13.3 | 5,438 / 466 |
| West gallery of Injeongjeon | `cd-injeong-west` | South and west galleries | gable, single eaves, no brackets | One course of long stones. Plaster and lattice windows, masonry outer wall | - | - | 34.9 x 77.1 x 7 | 3,388 / 112 |
| East gallery of Injeongjeon | `cd-injeong-east` | South and east galleries, galleries and corridor around Seonjeongjeon | gable, single eaves, no brackets | One course of long stones. Plaster, lattice windows and doors | - | - | 78.9 x 116.6 x 6.8 | 8,838 / 252 |
| Yeongyeongdang | `cd-yeongyeongdang` | Men's quarters 6 by 2 bays, joined to the women's quarters | hip-and-gable, single eaves, no brackets | Stone platform. Lattice doors, raised floor with a railing at the right end | - | 演慶堂 | 33.1 x 12.3 x 7 | 7,110 / 1,088 |
| Yeonghwadang | `cd-yeonghwadang` | 5 by 3 bays | hip-and-gable, double eaves, two-tier wing brackets | Stone platform with two front stairs. Open front veranda, lattice doors behind | 3 | 暎花堂 | 16.1 x 13.2 x 10.1 | 5,398 / 468 |
| Buyongjeong | `cd-buyongjeong` | Cross-shaped plan | hip-and-gable, double eaves, two-tier wing brackets | Stone platform, two stone posts standing in the pond. Folding lattice doors, railing all round | - | 芙蓉亭 | 11.1 x 10.9 x 6.9 | 7,288 / 914 |

## Changgyeonggung

The palace faces east, so the front of each model is east.

| Building | Model | Bays | Roof, eaves, brackets | Base, walls and doors | Roof figures | Name board | Size m (width x depth x height) | Triangles near / far |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Myeongjeongjeon | `cg-myeongjeongjeon` | 5 by 3 bays | hip-and-gable, double eaves, multi-cluster brackets | Two-tier terrace without balustrade, central ramp. Flower-lattice doors with transoms | 5 | 明政殿 | 27.4 x 30.6 x 14.7 | 9,140 / 492 |
| Myeongjeongmun | `cg-myeongjeongmun` | 3 by 2 bays | hip-and-gable, double eaves, multi-cluster brackets | Low platform, stairs front and back. Three pairs of plank doors | 5 | 明政門 | 19.6 x 13 x 12.1 | 5,270 / 466 |
| South gallery of Myeongjeongjeon | `cg-myeongjeong-south` | Gallery south of Myeongjeongmun | gable, single eaves, no brackets | One course of long stones, stepped with the ground. Open walk inside, masonry wall outside | - | - | 58.8 x 140.5 x 9.2 | 6,732 / 228 |
| North gallery of Myeongjeongjeon | `cg-myeongjeong-north` | Gallery north of Myeongjeongmun | gable, single eaves, no brackets | One course of long stones, stepped with the ground. Open walk inside, masonry wall outside | - | - | 44 x 158.4 x 9 | 7,082 / 256 |

## Gyeonghuigung

Heunghwamun stands at its present place west of the Seoul Museum of History.

| Building | Model | Bays | Roof, eaves, brackets | Base, walls and doors | Roof figures | Name board | Size m (width x depth x height) | Triangles near / far |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Heunghwamun | `kh-heunghwamun` | 3 by 2 bays | hipped, double eaves, multi-cluster brackets | Low platform, stairs front and back. Three pairs of plank doors | 5 | 興化門 | 21.4 x 14.8 x 12.8 | 5,080 / 354 |
