# Religious Building Exteriors

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/FAITH-CANON.md)

[Canonical Spec](../../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../../PRD.en.md) · [Graphics Rendering](../GRAPHICS-RENDERING-CANON.en.md#how-photo-spots-look) · [Terrain Data](../TERRAIN-DATA-CANON.en.md#cities) · [Three.js Production and Review](../../THREEJS-ART-PRODUCTION-CANON.en.md)

2026-12-27 · Every religious building on the Seoul map stands in the form of its own faith. Crosses and bell towers go only on churches and cathedrals. Domes, minarets, crescents, the Won Buddhist circle and other symbols are added only when a photo of that building shows them.

## Shared Model Types

The [type rules](../../../game-map/tools/factory/landmarks/instances.mjs) choose a shared model for each named building. For religious buildings, the [faith rules](../../../game-map/tools/factory/landmarks/faith.mjs) read the name first.

| Name | Model | Roof and symbols |
| --- | --- | --- |
| Church, cathedral, chapel | `church` | Pitched roof, bell tower, cross |
| Education halls, memorial halls and retreat centers of churches | `faith` | Flat roof, no symbol |
| Orthodox, Islamic, Cheondogyo, Won Buddhist, Salvation Army and Latter-day Saint buildings | `faith` | Flat roof, no symbol. A dedicated model replaces it once built |
| Religious facilities whose faith the name does not tell | `faith` | Flat roof, no symbol |
| Temple and shrine halls, pavilions, historic houses | `hanok` | Tiled roof. On hexagonal and octagonal pavilions the hips meet at the center |
| Temples of three or more storeys | `temple` | Walls and windows below, a tiled roof on top |

- The building register use "religious facility" alone never yields a church. Temples, the mosque and a museum carry the same use.
- A name ending in "사" is a temple only when it is on the temple list or its registered use is religious. Head offices, branch offices, public corporations, publishers and dormitories are not temples.
- "사당" means a shrine only at the end of a name. The National Assembly Building (국회의사당), Sadang-dong and Sadang Middle School take the model of their own use.
- Temple and shrine halls carry no name sign. Name boards appear only on dedicated models whose lettering was read from a photo.

All 4,935 shared models in service were compared against these rules. The 92 to change are in the [correction list](../../../game-map/tools/factory/models/links/faith.json) with building number, current type, new type, reason and source: 61 religious buildings, temples and shrines, and 31 other buildings whose name or use had been misread. The [test](../../../game-map/src/factory-faith.test.js) applies this list to the models in service and looks for any building standing in the wrong faith.

Seven palace halls (Geunjeongjeon and Geunjeongmun at Gyeongbokgung; Injeongjeon, Yeongyeongdang and Buyongjeong at Changdeokgung; Myeongjeongmun at Changgyeonggung; Heunghwamun at Gyeonghuigung) are not in the list, because the shared hall would cover the corridor courtyards with one roof. Dedicated palace models handle them.

## Temple hall members

A hall is built [member by member](../../../game-map/src/world-real/factory/models/sights/temple-hall.js): platform and steps, plinths and columns, tie beams, brackets, outer purlin, rafters and flying rafters, tiled roof and ridges, gable, doors, name board. Bay widths, column height, bracket steps, roof shape (hip-and-gable, gable, hip, pyramid), the start of the gable, corner lift, doors and colours are given per hall. Carved door leaves, mural panels, gable emblems and ridge dragons come from the [carved members](../../../game-map/src/world-real/factory/models/sights/temple-carved.js), stone haetae from the [stone beasts](../../../game-map/src/world-real/factory/models/sights/stone-beast.js).

- Lattice bars, carvings and rafter ends exist only in the near model. The far model keeps wall and door colours and the eave and ridge heights with fewer faces.
- Each bay is filled with what the photos show: lattice doors, a wall, framed panels, carved panels, a stone wall or red slats. Transoms, the coloured trims around a door, the motif on the lower door panel and the motif between brackets are also set per hall.
- Where the yard lies lower than zero in the model, the steps and the base go down by that much.
- Murals and carvings carry over colour and mass only. A picture that cannot be read in a photo is not invented.

## Name boards and letters

Board letters are drawn as [strokes](../../../game-map/src/world-real/factory/models/sights/plaque.js) in the order read from the photo. A board written right to left keeps that order. Letters that could not be read are left out and only the board stands.

## Church members

Walls, windows, doors, buttresses, brick corbels, pitched roofs and crosses come from the [church members](../../../game-map/src/world-real/factory/models/sights/church-parts.js). A window opens the wall and places the arch, reveal and glass separately. A cross stands only where a photo confirms it.

## Round members

Domes, round towers and cone roofs are [turned shapes](../../../game-map/src/world-real/factory/models/sights/round-parts.js). The profile points are heights and radii measured from photos. Smooth domes share normals between neighboring faces so that no facets show.

## Jogyesa Daeungjeon

The [One Pillar Gate](../../../game-map/src/world-real/factory/models/sights/jogyesa.js) on Ujeongguk-ro faces east and Daeungjeon faces south. Daeungjeon is seven bays wide and four deep, with five outer bracket steps and a hip-and-gable roof.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Platform | 36 x 24.6m, 1.6m high, steps on all four sides. The front center is closed, with a narrow stair on each side | Granite | Front and east photos, Seoul Shinmun |
| Front bays | 3.97, 3.97, 4.87, 4.87, 4.87, 3.97, 3.97m | Pairs of carved doors (plum, pine and cranes, peony, bamboo), three carved panels above each | Front photo, door photo |
| Side bays | Four of 4.32m: door, flower-panel door, then two bays of flower windows over murals | Green leaves, mural panels | East photo |
| Columns | 6.4m high on square 1.2m stone plinths, a verse board on each front column | Dark red paint | Front and east photos |
| Roof | Eaves 40.4 x 27.3m, corner tips at 12.2m, ridge ends at 19.6m | Grey tile, dragon heads on the ridge ends | Aerial photo, cameras solved from two photos |
| Gable | Red vertical boards with a gold ring and three dots 2.8m across (Three Jewels wheel), on the east gable only |  | East and southeast photos |
| Name board | 大雄殿 written right to left, leaning forward | Black board, gold letters, patterned red frame | Name board photo |
| One Pillar Gate | Three bays, 15.8m, gable roof 19.4 x 11.4m, board 大韓佛敎總本山曹溪寺 | Red columns on tall stone plinths | Two gate photos, aerial photo |

Faces without a photo: the west side and back of Daeungjeon (the west has doors and windows in the same order as the east, and the back only has the empty panels for the wall paintings the newspaper describes. The emblem of the west gable and the flowers and pictures on both faces were left out) and the back of the gate

Photos and reading: [Seoul Shinmun 2006-05-01](https://m.seoul.co.kr/news/plan/2006/05/01/20060501018001), [Encyclopedia of Korean Culture](https://encykorea.aks.ac.kr/Article/E0076933), [Southeast photo](https://commons.wikimedia.org/wiki/File:Jogye-sa_Buddhist_temple,_Seoul_%285%29_%2841087136622%29.jpg), [East photo](https://commons.wikimedia.org/wiki/File:Jogyesa_Temple_%281509839597%29.jpg), [Front photo](https://commons.wikimedia.org/wiki/File:Asia_Trade_Mission_%2815257719664%29.jpg), [Door photo](https://commons.wikimedia.org/wiki/File:Korea-Seoul-Jogyesa_Main_Hall_doors.jpg), [Name board photo](https://commons.wikimedia.org/wiki/File:Epigraph_on_the_Jogyesa_Main_Temple.jpg), [Gate photo](https://commons.wikimedia.org/wiki/File:Jogye-sa_Temple.JPG), [Gate front photo](https://commons.wikimedia.org/wiki/File:Jogye-sa_Buddhist_temple,_Seoul_%282%29_%2841087164662%29.jpg)

## Seoul Central Mosque

[Seoul Central Mosque](../../../game-map/src/world-real/factory/models/sights/seoul-mosque.js) (1976) is a white prayer hall with a broad staircase and terrace facing east-northeast. One white onion dome stands over the rear half of the roof, and an octagonal minaret stands on each side of the front. It has no cross and no bell tower. The dome and both minarets carry a crescent.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Plan | Prayer hall 18.5m wide and 23m long. A 4.2m wide mihrab projects from the middle of the rear wall. Front terrace 22.8m wide with its floor at 4.15m | White walls, grey paving | Aerial photo, city photo |
| Dome | One onion dome 8.6m across, on a 5.4m drum with sixteen arched windows, tip at 20.1m | White plaster | City and northwest photos |
| Two minarets | On both sides of the front, 9.35m from the center line. Stone base to 15.4m, lower balcony 15.9 to 17.2m, upper balcony 26.3 to 27.6m, an eight-column pavilion, roof eaves at 29.7m, crescent tip at 32.4m | Rock-faced stone, white shaft, black roof | Cameras solved from two photos |
| Four small turrets | Two at the rear corners and two at the middle of the side walls, tips at 14.6m | White plaster | City and northwest photos |
| Walls | Diamond lattice above (6.7 to 10.1m), a row of pointed arches below, parapet at 11.2m | White walls | City and northwest photos |
| Front portal | 7.7m wide, top at 12.45m. Three square windows above, three white-edged pointed arches and four blue-grey columns below | Grey stone panels | City photo |
| Lettering | الله أكبر stands in green raised letters at the top of the portal, 5.8m wide with strokes 1.8m tall. It reads from right to left with its joined strokes unbroken. The tail of the ra and the dot of the ba hang in front of the portal. It appears mirrored from behind | Green raised letters | City photo |
| Terrace and stairs | Railing at 5.0m, twenty steps, a blue band on the stair walls, a glass door on the east side of the ground floor | White walls, grey stone | City photo |

Faces without a photo: The ground floor of the west side (round arches from the 1976 completion photo), the ground floor of the rear wall (no windows), and the arches under the rear lattice (hidden by a house in the northwest photo and set out like the side walls)

Photos and reading: [Seoul Love magazine, Seoul Metropolitan Government](https://www.seoul.go.kr/story/architecture/2021/m_stroll_02.html), [Seoul Shinmun 2007-05-02](https://m.seoul.co.kr/news/2007/05/02/20070502026003), [Northwest photo](https://commons.wikimedia.org/wiki/File:Korea-Seoul-Itaewon-Seoul_Central_Mosque-01.jpg), [1976 completion ceremony photo](https://commons.wikimedia.org/wiki/File:%ED%95%9C%EA%B5%AD_%EC%9D%B4%EC%8A%AC%EB%9E%8C%EA%B5%90_%EC%A4%91%EC%95%99%EC%84%B1%EC%9B%90_%EC%A4%80%EA%B3%B5%EC%8B%9D,_1976-05-21_%28Completion_Ceremony_of_Seoul_Central_Mosque%29_23.jpg)

## Myeongdong Cathedral

[Myeongdong Cathedral](../../../game-map/src/world-real/factory/models/sights/myeongdong.js) (1898) is a brick church on a Latin cross plan with its bell tower at the northwest end. The walls are red brick. The buttresses, window surrounds, stair turrets and main porch are grey brick, and the roofs are pale green copper. When the building settings name this model, the older cathedral in the [Seoul landmark code](../../../game-map/src/world-real/seoul-landmarks.js) is not drawn and only gives the arrival view its position.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Plan | 68m long, 29m across the transepts. Six bays of nave and aisles (5.1m each), one transept bay, one choir bay, a five-sided apse and a low ambulatory around it | Red brick | Seoul Shinmun, aerial photo |
| Bell tower | 7m wide, eaves at 31.9m, spire tip at 46.7m, cross tip at 50.3m. The corner buttresses step back four times | Red brick walls, grey brick buttresses | Cameras solved from the front and side photos |
| Tower stages | From the ground up: door, paired lancet window (8.6m to 19m), clock (22.9m), two louvered belfry openings (25.9 to 29.8m) | Grey brick surrounds | Front photo |
| Around the spire | Four corner canopies, four gabled windows, four small lucarnes on the spire | Green copper | Front and side photos |
| Nave and aisles | Ridge at 24.4m, nave eaves at 20.1m, aisle roofs from 10.9 to 14.45m, three triangular dormers on each aisle roof | Pale green copper | Side photo |
| Windows | A paired lancet with a round light above in every bay. The transept ends have a three-light window with a six-petal round light (4.3m wide, 7.6 to 16.4m) | Dark glass, grey brick tracery | Side photo |
| Stair turrets | Two octagonal turrets beside the tower, eaves at 22m, cone tips at 25.2m, slit windows | Grey brick, green cones | Front and southwest photos |
| Three front doors | A pointed porch in the center (gable at 8.1m with a stone cross) and two side doors (lintels at 3.4m). Sloping quatrefoil parapets rise above the side doors | Granite gable, reddish brown leaves | Front, door and southwest photos |
| Clock | 2.1m across on the front and both sides of the tower | White rim, pale blue dial | Front, side and southwest photos |
| Crosses | One ringed iron cross on the spire, small crosses on the porch gable, transept gables, stair turrets and canopies | Iron, stone | Front and side photos |

Faces without a photo: The back of the ambulatory (walls and buttresses only, with no windows or doors)

Photos and reading: [Seoul Shinmun 2006-04-03](https://m.seoul.co.kr/news/life/2006/04/03/20060403018001), [Front photo](https://commons.wikimedia.org/wiki/File:Myeongdong_Cathedral_facade_2024-03-18.jpg), [Southwest photo](https://commons.wikimedia.org/wiki/File:Myeongdongchurch2025.jpg), [Side photo](https://commons.wikimedia.org/wiki/File:Myeongdong_Cathedral_01.jpg), [Main door photo](https://commons.wikimedia.org/wiki/File:Main_Entrance_Door_to_Myeongdong_Cathedral.jpg), [Brick detail photo](https://commons.wikimedia.org/wiki/File:External_Detail_on_the_Myeongdong_Cathedral.jpg), [East side photo 1](https://commons.wikimedia.org/wiki/File:%EB%AA%85%EB%8F%99%EC%84%B1%EB%8B%B9_%EC%B8%A1%EB%A9%B41.jpg), [East side photo 2](https://commons.wikimedia.org/wiki/File:%EB%AA%85%EB%8F%99%EC%84%B1%EB%8B%B9_%EC%B8%A1%EB%A9%B42.jpg)

## Yoido Full Gospel Church

The main hall of [Yoido Full Gospel Church](../../../game-map/src/world-real/factory/models/sights/yeouido-church.js) (1973) is a red brick church with a round worship hall inside a ring-shaped building. A shallow pale green dome covers the hall. A square front tower and a wide staircase face west-northwest. The dome carries no cross. One cross stands on the front tower and one hangs between two pillars in the forecourt.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Plan | Worship hall 58.8m across. The outer radius of the ring building is 49.3m on the southwest, 48.8m on the north and 35.2m on the northeast. The hall wall is exposed on the southeast | Red brick | Building outline, aerial photo |
| Heights | Ring building parapet 32.85m, dome edge 28.75m, dome top 32.3m, front tower 36.5m, cross tip 46.4m | White coping | Camera solved from the night photo, photos from across the river |
| Dome roof | 52.4m across, radial seams, a round vent at the top | Pale green metal | Aerial photo |
| Tall windows | Eight bays on the southwest and three on the north. Each is 6.5m wide from 7.8 to 26.8m. Metal bars cross in diamonds in front of the glass, and one square light box sticks out of each bay at 21m | Dark glass, pale grey-green bars, brick piers | Forecourt 360-degree photo, night photo |
| Front tower | 19.3m wide and 14.8m deep, with a front that bows out .8m at the centre. A 13.5m stone relief panel and a 3.5m red stone band sit 3.9m back, above two stone columns and glass doors | Red brick, pinkish grey stone, red granite | Forecourt 360-degree photo, photos from across the river |
| Slots beside the tower | Twelve white slabs stacked every 1.78m (8.0 to 28.8m) | White concrete | Night photo, photos from across the river |
| Staircase | 18.8m wide, rising 6m, with three rails. Stepped stone planters with low hedges on both sides | Grey stone, rough stone | Forecourt 360-degree photo, aerial photo |
| Tower lettering | "여의도순복음교회" and "YOIDO FULL GOSPEL CHURCH" at the top, 18.5m wide. The middle three letters are 2.8m tall, the others 2m and the English line .8m. The red stone band carries the same name, one line in Korean and one in English | White raised letters, gold letters | Forecourt 360-degree photo |
| Forecourt cross tower | 51.5m in front of the tower. 10.4m wide outside, bends at 32.9m, tips at 37.3m. Steel cross from 15.1 to 30m with its arms at 26.4m | White concrete, silver steel | Forecourt photo, photos from across the river |
| Walkway roof | A barrel roof that turns a corner behind the left planters, 3.4m wide and 4.3m high, with a white rib every 1.4m | Teal sheet, white ribs | Forecourt 360-degree photo, aerial photo |

Faces without a photo: The southeast wall of the hall and the northeast wall of the ring (plain brick without windows), and the north side of the ground floor (hidden by trees, no windows). The carving on the relief panel is blurred by the netting in front of it, so only the panel and the wire grid are modelled

Photos and reading: [Front at night](https://commons.wikimedia.org/wiki/File:20161204_%EC%97%AC%EC%9D%98%EB%8F%84%EC%88%9C%EB%B3%B5%EC%9D%8C%EA%B5%90%ED%9A%8C.jpg), [Forecourt photo](https://commons.wikimedia.org/wiki/File:Yoido_Full_Gospel_Church_Outdoor_Cross.JPG), [Across the river, 2024](https://commons.wikimedia.org/wiki/File:Yeouido_view_20240528.jpg), [From Dangsan railway bridge](https://commons.wikimedia.org/wiki/File:%EB%8B%B9%EC%82%B0%EC%B2%A0%EA%B5%90%EC%97%90%EC%84%9C_%EC%B4%AC%EC%98%81%ED%95%9C_%EC%97%AC%EC%9D%98%EB%8F%84.jpg), [360-degree photos on the church site](https://mv.fgtv.com/)

## Seoul Anglican Cathedral

[Seoul Anglican Cathedral](../../../game-map/src/world-real/factory/models/sights/anglican.js) is a Romanesque church designed by Arthur Dixon. Part of it was built in 1926 and the rest was finished in 1996. A square tower stands over the crossing of its cruciform plan. The walls are granite and the arches are filled with red brick. The main roofs have orange tiles, and the turrets and apses have black tiles.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Plan | 63m long, 42m across the transepts. Nave and aisles of five bays, a semicircular baptistery on the west, a polygonal sanctuary on the east | Granite | Building outline, Seoul Shinmun |
| Crossing tower | 8.2m wide. String course at 15.2m, eaves at 19.35m, apex at 23m, cross tip at 25.2m. Two paired bell arches and two lower windows on each side | Granite, brick arches, orange tiles | Cameras solved from the northwest and southwest photos |
| Nave | Eaves at 10.6m, ridge at 13.95m. Seven upper windows with brick panels between them, corbels under the eaves | Granite, red brick | Northwest and southwest photos |
| Aisles | Eaves at 4.9m. Five round arches filled with brick, each with a pair of windows | Granite, red brick | Southwest photo |
| West front | Gable at 14.75m, a round window, three paired windows, two turrets (eaves at 13.25m), six brick arches around the baptistery | Granite, black tiles | Northwest and southwest photos |
| Two gabled blocks on the west | Ridge at 10.5m. The south block has three windows, an arched door, a crucifix and its small wooden roof | Granite, black gutters | Southwest photo |
| Transepts | Eaves at 9.1m, ridge at 12.25m. Two turrets (eaves at 11.25m) and a round window at each end, a gabled porch on the west side | Red brick upper wall, granite | Northwest and southwest photos |
| East end | Nine arched windows on the three faces of the sanctuary, a gable with a stone cross, two turrets (eaves at 10.4m), semicircular side apses | Granite, black tiles | East photo |
| Crosses | An iron cross on the crossing tower, a stone cross on the east gable, a crucifix over the south door | Iron, stone, wood | Three photos |

Faces without a photo: The door of the northwest gabled block (windows only, no door) and the lower walls at the transept ends (hidden by trees, brick arches only)

Photos and reading: [Seoul Shinmun 2006-04-17](https://m.seoul.co.kr/news/life/2006/04/17/20060417018001), [Northwest photo](https://commons.wikimedia.org/wiki/File:KSH_Jeongdong_%2884%29.JPG), [Southwest photo](https://commons.wikimedia.org/wiki/File:Seoul_Anglican_Cathedral_in_2026_%283%29.jpg), [East photo](https://commons.wikimedia.org/wiki/File:Seoul_Anglican_Cathedral_in_2026_%281%29.jpg), [Transept photo](https://commons.wikimedia.org/wiki/File:Seoul_Anglican_Cathedral_in_2026_%282%29.jpg)

## St. Nicholas Orthodox Cathedral

[St. Nicholas Orthodox Cathedral](../../../game-map/src/world-real/factory/models/sights/orthodox.js) is a Byzantine church designed by Cho Chang-han and built in 1968. A green copper dome stands over the center of its cruciform plan, and segmental tiled vaults cover the four arms. A porch of three arches stands in front of the east facade, with a free-standing belfry to its left. The ends of the crosses open into three lobes.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Plan | Arms 19.4m and 22.4m long, 11.3m and 10.3m wide. An apse of 3.2m radius on the west | White walls | Building outline, aerial photo |
| Dome | Hemisphere of 5.48m radius from 12.75m to 18.3m, cross tip at 20.2m | Green copper | Camera solved from the northeast photo |
| Drum | 5.1m radius, 10.7 to 12.7m, sixteen pairs of windows | White wall, dark frames | Northeast photo, dome interior photo |
| Arm roofs | Segmental vaults with eaves at 7.9m and crown at 10.45m. Gable parapets at 10.78m | Red-brown tiles, grey coping | Northeast photo |
| Gables | A segmental niche 8.7m wide, a round window 1.9m across with a thick ring, a cross in front of the crown (east and north) | White walls | Northeast photo |
| Side bays | Arched niches 1.6m wide and 7.2m high, lined with brick. A white slab inside each has a round-headed window (5.0 to 5.9m) over a square one (2.05 to 3.8m) | Red brick, white walls | Northeast photo, interior photo |
| Porch | One large arch of 1.5m half width and two small ones, crown at 6.24m. Three vaults run back to the facade | White walls, grey roof | Northeast photo, aerial photo |
| Main door | Double wooden doors under a semicircular mosaic. St. Nicholas is shown half length with a halo on a gold ground. The small lettering in the mosaic is left out | Wood, gold mosaic | Main door photo |
| Belfry | 3m wide, arches on four sides with crowns at 7.8m, a small red dome at 9.3m, five bells | White walls, red tiles | Seoul Shinmun, northeast photo |

The white wall is painted `#b5b4b1`, 46% reflectance. That reflectance comes from the sunlit white wall in the [daytime photograph of L7 Myeongdong](HOTEL4-CANON.en.md). The northeast photo was taken on an overcast day and shows no sunlit wall to measure. When the wall was painted `#fbfaf6`, the evening sun bleached the west apse and the walls. The white trim, the door surround and the mosaic are lowered with the wall and keep their brightness relative to it.

Faces without a photo: The south gable and its side door (same as the north, with no cross on the gable), the west apse (no windows), the leaves of the side doors (wooden doors and a semicircular window from the interior photo), and the top of the belfry (hidden by a tree, no cross)

Photos and reading: [Seoul Shinmun 2007-05-30](https://m.seoul.co.kr/news/2007/05/30/20070530023003), [Northeast photo](https://commons.wikimedia.org/wiki/File:Seoul_St.Nicholas_Cathedral.jpg), [Main door photo](https://commons.wikimedia.org/wiki/File:Seoul_St.Nicholas_Cathedral_Front.jpg), [Dome interior photo](https://commons.wikimedia.org/wiki/File:Seoul_St.Nicholas_Cathedral_Dome.jpg), [Interior photo](https://commons.wikimedia.org/wiki/File:St._Nicholas_Cathedral_%28Seoul%29_7.jpg)

## Cheondogyo Central Temple

[Cheondogyo Central Temple](../../../game-map/src/world-real/factory/models/sights/cheondogyo.js) was begun in 1919 and opened in 1921. It has granite foundations and red brick walls. A two-storey front block with a tower in the middle faces the yard, and a wide hall without inner columns runs behind it. It has no cross and no bell.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Tower shaft | 6.62m wide. The four sides project in a cross shape: corner shoulders at 17.25m, then the wall steps at 18.1m, 18.8m and 19.6m. Eight stone balls stand on the 19.6m shoulders | Red brick, white coping stones | Front, southeast and west photos |
| Large arched windows | One on each side. Outer radius 1.8m, sill at 13.2m, crown at 17m. Two rings and a row of small circles in the tracery (none on the back) | White stone surround, white tracery | Front, southeast and west photos |
| Tower front | Below the large window: a checkered band, twin windows (10.56 to 12.24m), four white bands and a large square window (5.95 to 8.52m). The brick on both sides steps in four times | Red brick, white stone | Front photo |
| Belfry stage | 5.04m wide, top at 22.95m. Three arched windows and three brick panels between white bands on each side | Red brick, white stone | Front, southeast and west photos |
| Dome and finial | A square dome at 25.5m, a drum, a ring, a small dome, a ribbed neck, a leaf-shaped head (31.5m) and a lightning rod (32.9m) | Dark brown copper, weathered bronze | Southeast and west photos |
| Pylons beside the door | Round heads at 12.3m, 1.47m wide. Thirteen overlapping discs are carved on a stone panel. Below are 5.9m granite piers, two-step plinths and iron lanterns | Red brick, white stone, granite, iron | Front and southeast photos |
| Door | Four receding round arches, outer half width 1.95m, crown at 4.45m. Four raised square stones above, three stone steps in front | Granite, dark wooden doors | Front and southeast photos |
| Name board | A vertical wooden board to the left of the door that reads 天道敎中央大敎堂 | Wood, dark lettering | Southeast photo |
| Front block | Eaves at 10.5m, gable crown at 12.6m. Each wing has two arched windows above (5.88 to 8.31m) and two square windows below (2.05 to 3.76m). Each side has two arched windows above and one below. A band of small arches under the eaves, two chimneys at each end | Red brick, white stone | All four photos |
| Base course | 1.92m high, with two thick rounded mouldings | Granite | Southeast and east photos |
| Hall | 18m wide with seven piers 3.6m apart, a tall arched window in each bay (2.15 to 5.68m), a pierced parapet from 8.2 to 8.9m, ridge at 11.1m and a round ventilator 2.8m across | Red brick, white stone, grey metal roof | East and west photos, aerial photo |
| Side door | An east door with stone steps between the front block and the first pier | Wood, granite | East photo |

Faces without a photo: The rear wall of the hall and the stage block (no windows), the windows on the west side of the hall (same as the east), the large window on the back of the tower (surround and glass only, no tracery), and the glazing bars of the hall windows (hidden by trees, same as the front block)

Photos and reading: [Encyclopedia of Korean Culture](https://encykorea.aks.ac.kr/Article/E0055823), [Front photo](https://commons.wikimedia.org/wiki/File:%EA%B0%80%EC%9D%84_%EC%98%B7_%EC%9E%85%EC%9D%80_%EC%B2%9C%EB%8F%84%EA%B5%90_%EC%A4%91%EC%95%99%EB%8C%80%EA%B5%90%EB%8B%B9.jpg), [Southeast photo](https://commons.wikimedia.org/wiki/File:Cheondogyo_Jungang_Daegyodang.jpg), [East photo](https://commons.wikimedia.org/wiki/File:%EC%B2%9C%EB%8F%84%EA%B5%90_%EC%A4%91%EC%95%99%EB%8C%80%EA%B5%90%EB%8B%B9.jpg), [West photo](https://commons.wikimedia.org/wiki/File:Insa-dong_%EC%9D%B8%EC%82%AC%EB%8F%99_October_1_2020_17.jpg)

## Salvation Army Central Hall

[Salvation Army Central Hall](../../../game-map/src/world-real/factory/models/sights/salvation-army.js) is a two-storey red brick building that opened in 1928 as an officer training college. A porch with four stone columns stands in front of the middle block, and long wings on both sides give the plan the shape of the character 山. It has housed the Jeongdong 1928 Art Center since 2019. This building has no cross.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Porch columns | Four, 7.7m tall, .73m across at the bottom and .57m at the top, with square plinths, a ring and square caps | Grey granite | Front, porch and southwest photos |
| Beam | A plain stone course from 8.22 to 8.64m with two courses of dressed stone above it, up to 9.32m | Grey granite | Front, porch and southwest photos |
| Porch gable | 10.4m wide, crown at 12.6m, dark eaves in two steps, with a roof running back to the main block | Red brick, dark brown eaves, grey metal roof | All four photos |
| Gable stone | 2.02 by .98m. It reads 救世軍士官學校 from right to left, with 1928 below | White granite, dark lettering | Porch photo |
| Door | 1.76m wide, up to 3.5m. Two fanlights over two glass doors, a stone surround and a hanging lantern | Stone, dark brown frame | 2020 front photo |
| Sign | A wood-coloured board of 2.58 by .56m over the door with two lines, Jeongdong1928 / Art Center | Wood-coloured board, dark lettering | 2020 front photo, door photo |
| Windows of the middle block | Five above (4.95 to 7.3m) and four below (1.24 to 3.43m). Paired sash windows with eight panes in each half. Stone sills, and stone lintels on the lower floor | Dark brown frames, white granite | Both front photos, porch photo |
| White band | Under the eaves from 8.3 to 8.8m, with both ends turning down to 7.63m. From 7.66 to 8.24m inside the porch | White paint | Both front photos |
| Roof of the middle block | Eaves at 9.12m, ridge at 15.42m. The end walls rise above the roof and carry coping stones | Grey metal roof, grey coping | Both front photos, southwest photo |
| Wings | 9.2m wide. Three windows above (4.9 to 7.25m), two below (1.1 to 3.41m) and a door in the middle. A round window with cross bars in the gable | Red brick, white band, dark brown eaves | Southwest photo |
| Wing doors | A small gable on two brackets, crown at 4.6m. A fanlight over a four-panel door | White granite, dark brown door | Southwest photo |
| Platform and steps | The platform is .48m high, with four steps and sloping stones on both sides | Grey granite | Both front photos |
| Flagpole | Behind the porch gable, up to 17.3m | Grey steel | All four photos |

Faces without a photo: The outer side walls and rear walls of the wings, the rear wall of the middle block, and the low block behind it (no windows). The height of the low block comes from its number of floors in the building register

Photos and reading: [Seoul city article on Jeongdong 1928 Art Center](https://mediahub.seoul.go.kr/archives/1303658), [Southwest photo and door photo](https://mediahub.seoul.go.kr/archives/1502102), [Front photo](https://commons.wikimedia.org/wiki/File:Salvation_Army_Korea_Territory.jpg), [Porch photo](https://commons.wikimedia.org/wiki/File:KSH_Jeongdong_%2876%29.JPG)

## Jinkwansa

[Jinkwansa](../../../game-map/src/world-real/factory/models/sights/jinkwansa.js) is a temple on the western foot of Bukhansan. The main hall and Myeongbujeon stand side by side on the northeast of the yard, Hongjeru and the bell pavilion Dongjeonggak face them across it, and Jeokmukdang closes the southeast. Nahanjeon, Dokseongjeon and Chilseonggak stand together on higher ground beside Myeongbujeon. Bay widths, eave heights and ridge heights of all eight halls come from solving the camera and the size together from front photos. Each hall is a model of its own with its own building number.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Main hall | Five bays of 2.43m in front, three of 2.33m on the side. Columns 3.36m, three-step brackets with one set between columns, eaves reaching out 2.62m, eave corners at 6.3m, ridge ends at 10m | Blue tiles, green lattice doors with pink lower panels, blue transoms, red gables | Summer photos from the front and northwest, winter photo 050 |
| Yard of the main hall | A pair of stone lanterns (2.84m, 4.4m apart), an offering stone between them, steps with stone side walls | White granite | Summer photos from the front and northwest |
| Myeongbujeon | Three bays (2.76, 3.72, 2.76m) by two. Columns 3m, three-step brackets, eave corners at 5.8m, ridge at 8.3m. Three door leaves in each side bay | Blue-green tiles, green lattice doors, pink and blue door trims | Winter photo 062, summer photo 025 |
| Nahanjeon | Three bays (2.38, 2.68, 2.38m) by one of 4.62m. Columns 3m, eaves at 4.1m, ridge at 5.9m. Four paintings on the upper southwest wall over an apricot wall | Blue tiles, green lattice doors, blue and orange door trims, red gable boards | Summer photo 036, winter photo 064 |
| Hongjeru | Three bays of 4.12m by two. Floor at .68m, columns 2.55m, eaves at 4.5m, ridge ends at 8.7m. Four door leaves in each bay and a railed porch on the yard side | Blue-green tiles, green lattice doors, blue transoms, red railing | Summer photo 035 |
| Dongjeonggak | One bay of 3.08m. Stone base 1.15m, six steps with four lotus-topped posts, columns 2.15m, eave corners at 5.2m, finial top at 7.7m. Red slats on all four sides and a bell inside | Grey tiles, stone finial, rough stone | Summer photos 030 and 033, winter photo 056 |
| Dokseongjeon | One bay of 2.44m, 2.24m deep. Eaves at 2.9m, ridge at 3.9m. Four slatted door leaves, side walls of stone below and red boards above | Grey tiles, blue-green doors, stone walls | Winter photo 070 |
| Chilseonggak | Three bays (1.27, 2, 1.27m), 3.36m deep. Base of two steps .52m, eaves at 2.9m, ridge at 4.3m. Two, four and two slatted door leaves | Grey tiles, blue-green doors, stone walls | Winter photo 070 |
| Jeokmukdang | Three bays (3.77, 3.7, 3.77m) by two. Columns 2.8m, eave corners at 4.5m, ridge ends at 7.9m. Wooden doors and windows in two bays and an apricot wall in the third | Grey tiles, red gables with a green ring, three white jewels inside the northeast one, apricot side walls | Summer photo 029, winter photo 076 |
| Name boards | 大雄殿, 冥府殿, 羅漢殿, 弘濟樓, 動靜閣, 獨聖殿, 寂默堂, all written from right to left | Gold letters on black boards, white letters on Jeokmukdang | The front photo of each hall |

Faces without a photo: The rear of all eight halls (continued from the side walls), the two rear bays on the southeast side of the main hall and the northeast side of Nahanjeon (the picture panels were left empty), the inside of the green ring on the southwest gable of Jeokmukdang, the east side of Myeongbujeon and the pattern inside the blue ring on its gable, the middle of the gable of the main hall, the side and rear walls of Hongjeru, and the right sides of Dokseongjeon and Chilseonggak. The verse boards could not all be read and stay as plain black boards, and the name board of Chilseonggak is unconfirmed. The front of the bases of the main hall and Myeongbujeon goes .6 to .8m lower to meet the slope of the map ground. Nagawon has no close photo and keeps the shared hanok model

Photos and reading: [Main hall, front](https://commons.wikimedia.org/wiki/File:Jinkwansa_20220725_024.jpg), [Main hall and Jeokmukdang](https://commons.wikimedia.org/wiki/File:Jinkwansa_20220725_029.jpg), [Main hall in winter](https://commons.wikimedia.org/wiki/File:Jinkwansa_20230126_050.jpg), [Myeongbujeon, front](https://commons.wikimedia.org/wiki/File:Jinkwansa_20230126_062.jpg), [Myeongbujeon name board](https://commons.wikimedia.org/wiki/File:Jinkwansa_20220725_025.jpg), [Nahanjeon, front](https://commons.wikimedia.org/wiki/File:Jinkwansa_20220725_036.jpg), [Nahanjeon, side](https://commons.wikimedia.org/wiki/File:Jinkwansa_20230126_064.jpg), [Hongjeru](https://commons.wikimedia.org/wiki/File:Jinkwansa_20220725_035.jpg), [Dongjeonggak, front](https://commons.wikimedia.org/wiki/File:Jinkwansa_20220725_030.jpg), [Dongjeonggak, corner](https://commons.wikimedia.org/wiki/File:Jinkwansa_20220725_033.jpg), [Dokseongjeon and Chilseonggak](https://commons.wikimedia.org/wiki/File:Jinkwansa_20230126_070.jpg), [Jeokmukdang, side](https://commons.wikimedia.org/wiki/File:Jinkwansa_20230126_076.jpg), [Weekly Kyunghyang article](https://weekly.khan.co.kr/article/202202111755501)

## Hwagyesa

[Hwagyesa](../../../game-map/src/world-real/factory/models/sights/hwagyesa.js) is a temple on the eastern foot of Bukhansan. The main hall stands on the top terrace facing east-southeast, with Myeongbujeon on its right facing south-southwest. Sizes of the main hall come from solving the cameras of two front photos and one southeast photo together, and Myeongbujeon was measured with the same southeast camera. Where the 1990s photos and the photo after repainting differ, the model follows the newer one.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Main hall | Three bays in front (2.92, 2.88, 2.92m) and three on the side (1.94, 3.02, 1.94m). Columns 2.15m, three-step brackets with two sets between columns, eaves reaching out 1.78m, eave corners at 4.9m, ridge ends at 7.9m | Grey tiles, red columns, blue-green outer leaves folded open over wooden glazed doors, purple and orange door trims | Wiki photo, two encyclopedia photos |
| Side walls of the main hall | Yellow boards .9m high below and blue-framed paintings of the life of Buddha .82m high above | Yellow boards, blue frames | Commons photo 4, encyclopedia photo |
| Front of the main hall | Stone steps 14.4m wide, a pair of stone lanterns on the terrace and one lantern at the lower left | White granite | Two encyclopedia photos |
| Myeongbujeon | Three bays (2.47, 3.02, 2.47m) by two of 3.1m. Columns 2.7m, eaves at 3.3m, ridge ends at 6m. Dark blue transoms over the doors | Grey tiles, dark blue-green doors, yellow boards with paintings, red gable boards | Encyclopedia photo |
| Name boards | 大雄殿 and 冥府殿, written from right to left | Gold on black for the main hall, white on dark for Myeongbujeon | Wiki photo, encyclopedia photo |

Faces without a photo: The rear of the main hall (the encyclopedia text says it is a board wall, so yellow boards were used), the two rear bays of its north side, and the west side and rear of Myeongbujeon. The verse boards are plain white. The map ground in front of the main hall is lower than in the photos, so the steps continue two or three steps further down. Bohwaru, the bell pavilion and Daejeokgwangjeon have no building outline on the map and were not made. The living quarters keep the shared hanok model

Photos and reading: [Main hall, front](https://dh.aks.ac.kr/~heritage/wiki/index.php/화계사_대웅전), [Two 1990s photos of the main hall](https://encykorea.aks.ac.kr/Article/E0064548), [Paintings on the side wall of the main hall](https://commons.wikimedia.org/wiki/File:Hwa_Gye_Sa_4.jpg), [Yard in front of the main hall](https://commons.wikimedia.org/wiki/File:Hwa_Gye_Sa_3.jpg)

## Heungcheonsa

[Heungcheonsa](../../../game-map/src/world-real/factory/models/sights/heungcheonsa.js) is a temple on a hill in Donam-dong. Geungnakbojeon stands with its back to the hill facing north-northeast, and Myeongbujeon stands beside its yard one level lower, facing southeast. Sizes of Geungnakbojeon come from solving the cameras of the front and both side photos together, and Myeongbujeon was measured from its front photo. The props under the eaves of Geungnakbojeon in the photos were temporary supports before repair and were left out.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Geungnakbojeon | Three bays in front (3.03, 3.12, 3.03m) and three on the side (1.94, 2.12, 1.94m). Stone footings .4m, lintel at 2.8m, three-step brackets with two sets between columns in front and one on the sides, eaves reaching out 1.8m, eave corners at 5.1m, ridge ends at 8.6m | Grey tiles, red columns, green-framed leaves with white paper, blue-green flower lattice doors, blue and red door trims | Three Commons photos |
| Side walls of Geungnakbojeon | A guardian painting in each bay on the northwest, paintings over two bays and a door in the front bay on the southeast. Red brick under the walls | Paintings on blue-green with blue frames | Commons photos 2 and 3 |
| Dragon heads of Geungnakbojeon | One on each column of the middle bay | Greyish white wood | Commons photo 1 |
| Myeongbujeon | Three bays (2.93, 3.36, 2.93m) by two. Lintel at 2.9m, eaves at 4.7m. Four slatted door leaves in each bay with blue transoms above | Green doors, white lower panels with red patterns, black verse boards | Encyclopedia photo and text |
| Name boards | 極樂寶殿 reads from right to left and 冥府殿 from top to bottom | Ochre letters on black, gold letters on red | Commons photo 1, encyclopedia photo |

Faces without a photo: The rear of Geungnakbojeon (red boards), the sides and rear of Myeongbujeon (the encyclopedia text says the board walls are split into upper and lower painted panels, so only the panels were made), and the ridge height of Myeongbujeon (hidden by trees, so it follows the roof pitch of Geungnakbojeon). The lower part of two bays on the southeast side of Geungnakbojeon is hidden by shelves and stays as red boards. The verse boards are plain black. Daebang was not made this time and keeps the shared hanok model

Photos and reading: [Geungnakbojeon, front](https://commons.wikimedia.org/wiki/File:Heungchunsa_Geukrakbojeon.jpg), [Geungnakbojeon, southeast side](https://commons.wikimedia.org/wiki/File:Heungchunsa_Geukrakbojeon2.jpg), [Geungnakbojeon, northwest side](https://commons.wikimedia.org/wiki/File:Heungchunsa_Geukrakbojeon3.jpg), [Myeongbujeon, front photo and description](https://encykorea.aks.ac.kr/Article/E0066061)

## Gaeunsa

[Gaeunsa](../../../game-map/src/world-real/factory/models/sights/gaeunsa.js) is a temple in Anam-dong. The main hall stands on a high stone terrace facing southeast, Mitajeon stands on the right side of the yard, and Sallyeonggak, Geumnyunjeon and Cheontaegak share one roof on the hill behind the main hall to the left. The camera and size of each building were solved together from one front photo, and roof width and depth follow the building outline on the map.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Main hall | Five bays (2.42, 3.45, 3.6, 3.45, 2.42m). Columns 3.5m, lintels .92m, four-step brackets with two sets between columns and one in the end bays, eaves reaching out 3.55m, eave corners at 6.4m, ridge ends at 11.4m | Dark grey tiles, red columns, flower lattice doors, lotus lower panels, dragon heads on the two middle columns | Commons photo 1 |
| Terrace of the main hall | 3.5m from the yard to the floor. Stone steps 4.7m wide with rails and four stone posts, stone lions on the lower two, a pair of stone lanterns (2.96m) at both ends | Granite mixed with ochre stone | Commons photo 1 |
| Mitajeon | Three bays (2.77, 2.76, 2.77m). Columns 2.6m, eaves at 2.9m, ridge ends at 5.8m. Four slatted door leaves in each bay | Grey tiles, blue-green doors, an ochre strip and green vine carving over the doors | Commons photo 4 |
| Sallyeonggak, Geumnyunjeon and Cheontaegak | Three bays (2.58, 2.84, 2.58m). Columns 2.8m, eaves at 3.6m. Outer door leaves folded open in each bay | Grey tiles, green door frames with white paper, a blue strip over the doors | Commons photo 2 |
| Name boards | 大雄殿, 弥陀殿, 山靈閣, 金輪殿 and 天台閣, all written from right to left | Gold letters on black, white letters on 山靈閣 and 天台閣 | The front photo of each building |

Faces without a photo: The sides and rear of all three buildings (red board walls), the number of side bays of the main hall, and the ridge height of Sallyeonggak, Geumnyunjeon and Cheontaegak (the same pitch as Mitajeon). The verse boards are plain black. The two flag poles and the candle shrine in front of the terrace and the entrance gate were left out, and the living quarters keep the shared model

Photos and reading: [Main hall, front](https://commons.wikimedia.org/wiki/File:Gaeunsa_Daeungjeon.jpg), [Sallyeonggak, Geumnyunjeon and Cheontaegak](https://commons.wikimedia.org/wiki/File:Gaeunsa_Geumryunjeon.jpg), [Mitajeon](https://commons.wikimedia.org/wiki/File:Gaeunsa.jpg)

## Doseonsa

[Doseonsa](../../../game-map/src/world-real/factory/models/sights/doseonsa.js) is a temple in the Ui-dong valley of Bukhansan. Coming up the road, Cheongdam Memorial Hall comes first, and its rooftop is the front yard and car park. The three-storey Hoguk Chamhoewon stands at the inner side of that yard facing northeast, and the main hall stands beyond a higher yard behind it, facing the same way. The cameras and sizes were solved from temple stay photos of February and August 2026, and the photo that shows all three buildings set their heights against each other. The front yard is at 318.1m above sea level, the floor of Hoguk Chamhoewon at 318.7m and the floor of the main hall at 326.9m.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Main hall | Five bays (2.48, 2.56, 5.12, 2.56, 2.48m) by three (2.93, 3.54, 2.93m). Columns 3m, lintels .68m, three-step brackets, eaves reaching out 3.4m at 4.7m, eave corners at 6m, ridge ends at 10.4m | Blue-green tiles, red columns, blue-green flower lattice doors in violet frames, murals on the side walls | Photo on the temple website, temple stay photo 6 |
| Terrace of the main hall | 2.8m above the yard, 18.5m wide. Steps rise from both sides to a middle landing 1.6m below the floor, then up the middle. A stone rail with ball-topped posts and lanterns in turn, and a pair of stone lanterns on the landing | White granite rail, grey terrace | Temple stay photo 6, photo on the temple website |
| Hoguk Chamhoewon | Six bays of 4.7m by three of 4.47m, three storeys. Balconies at 3.3m and 6.6m, eaves at 11m, eave corners at 11.4m, ridge ends at 16.2m | Blue-green tiles, red columns and window frames, dark green slatted windows, blue vertical strips, white stone | Temple stay photo 1 and the October photo, Commons photo |
| Front of Hoguk Chamhoewon | A one-storey wing with two bays of green doors and the Manjusri statue on its roof, low yellow wings on both sides, and a lift tower (12.7m) with bridges on the left | Green doors, yellow panels, white stone statue, dark grey metal | Temple stay photo 1, photo 12 of the temple tour page |
| Cheongdam Memorial Hall | 6.6m from the ground to the rooftop yard at the front and 4.1m at the entrance. Stone balustrade, blue-green tiled eaves reaching out 1m, round corner columns, a black canopy of 7.4 by 3.9m on two round columns, flower lattice doors, 卍 and lotus reliefs on the wall, a store and the soy jar terrace on the roof | Large beige stone slabs, blue-green tiles, gold letters on black stone | Temple stay photo 1 and the aerial photo, photo 11 of the temple tour page |
| Gables | Main hall, right: a thick gold ring on red boards. Hoguk Chamhoewon: a red disc on blue on the right, 卍 on white on the left | Colours as photographed | Temple stay photo 6 and the October photo, Commons photo |

Faces without a photo: The rear of all three buildings, the inside of the gold ring on the right gable of the main hall, the left gable of the main hall (no ring) and the two rear bays of its left wall (empty picture panels), and the front and left faces of Cheongdam Memorial Hall. The left gable of Hoguk Chamhoewon in 2026 could not be checked, so it follows the 卍 in the older photo released by the encyclopedia, and the inside of the red disc on the right gable is cut off in the photo and left empty. The lantern racks outside the balconies, the canopies over the yard and the verse texts were left out. Myeongbujeon, Samseonggak, the rock Buddha hall and the bell pavilion keep the shared model

Photos and reading: [Main hall, front, on the temple website](http://www.doseonsa.org), [Hoguk Chamhoewon, Cheongdam Memorial Hall and aerial photos](https://www.templestay.com/fe/MI000000000000000062/temple/introView.do?templeIdTmp=doseonsa), [Layout and names of the buildings](http://www.doseonsa.org/bbs/content.php?co_id=2010), [Hoguk Chamhoewon, left gable](https://commons.wikimedia.org/wiki/File:Encykorea-서울_도선사_중_호국참회원_일원.jpg), [Floors and completion of Hoguk Chamhoewon](https://encykorea.aks.ac.kr/Article/E0015707)

## Gilsangsa

[Gilsangsa](../../../game-map/src/world-real/factory/models/sights/gilsangsa.js) is a temple on a hillside in Seongbuk-dong. It was converted from the hanok of a restaurant named Daewongak, so the front gate is the old restaurant gate and Geukrakjeon is an unpainted U-shaped hanok. Jijangjeon (2005) and Seolbeopjeon (2008) were built later. The cameras and sizes of each building were solved from photos taken in 2020 and 2022, and the depth of Jijangjeon and the gate was fixed with two photos taken from different sides.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Geukrakjeon, main body | Three bays over 11.5m (5.3m in the middle), columns 2.6m, eaves 3.4m, ridge ends 7.2m. The door leaves are folded to both sides so the inside shows. A two-bay wing reaches out at the rear | White paper doors and brown wood | Seoul city news photo (2020) |
| Geukrakjeon, side wings | Two bays (5.7m) at the front and five bays (15.5m) along the side. White footing, wooden panel, paired windows between white walls, transom. Eaves 3.65m, eave corners 4.5m, ridge ends 7.2m | Plaster, brown wood, dark grey tiles, orange-brown gables | Seoul city news photos (2020, 2022) |
| Geukrakjeon, platform | 1.5m above the yard, with 8.1m wide stone steps in front of the main body | Beige stone | Same photos |
| Jijangjeon, upper hall | Five bays (2.83, 3.64, 3.64, 3.64, 2.83m) by three (2.83, 4.38, 2.83m). Diagonal lattice doors and transoms, eaves 12.3m, ridge ends 18m. The gable has no wind board: wooden posts and beams show on the white wall | Reddish brown wood, white walls, dark grey tiles | Seoul city news photo (2022), photo 3 of the temple tour page |
| Jijangjeon, two lower storeys | Four bays of 5.45m, stone piers .95m wide, windows with lattice screens. A projecting floor and a stone rail with three bars at each storey | Granite | Same photos |
| Front gate | 3.8m between the gate posts, two bays of lower wings on each side. Upper eaves 6.2m and ridge ends 8.8m, side eaves 3.7m. Brackets also stand between the columns. The side roofs stop at the gate posts and are closed with red boards | Red columns, yellow panels, blue-green paintwork | Seoul city news photos (2020, 2022) |
| Seolbeopjeon | Eight bays of 4.9m, four-leaf lattice glass doors with transoms, three tiers of white plaster beside each column. Eaves 3.4m, ridge ends 6.8m. A lower entrance with a pair of glass doors at the right end | Reddish brown wood, white plaster, grey tiles, concrete | Seoul city news photos (2022) |

Faces without a photo: The rear and outer left side of Geukrakjeon (only the roof shape in the aerial photo was followed), the rear and left side of Jijangjeon, and the rear and both ends of Seolbeopjeon. The outside stairs to the right of Jijangjeon, banners and the verses on the gate were left out. The stone pagoda and lanterns in front of Geukrakjeon and the bell pavilion have no outline on the map and were not built. Jeongmukdang, Jinyeonggak, the meditation hall and Cheonghyangdang keep the shared model

Photos and reading: [Geukrakjeon yard, Jijangjeon, rear of the gate, Seolbeopjeon](https://mediahub.seoul.go.kr/archives/2005035), [Geukrakjeon, front](https://mediahub.seoul.go.kr/archives/1504197), [Front gate](https://mediahub.seoul.go.kr/archives/1502139), [Names and years of the buildings, right side of Jijangjeon](https://www.gilsangsa.or.kr/content/page15), [Geukrakjeon in 2009](https://commons.wikimedia.org/wiki/File:길상사(吉祥寺,_Gilsangsa_Temple)_091122_13.jpg)

## Bongeunsa

[Bongeunsa](../../../game-map/src/world-real/factory/models/sights/bongeunsa-halls.js) is a temple at the foot of Sudosan in Samseong-dong. Daeungjeon, Beopwangnu, Seonbuldang, Jijangjeon, Yeonggak, Mireukjeon, Panjeon, the bell pavilion and Yeonhoe Dawon were each measured and built separately. Yeonhoe Dawon is the former bell pavilion, and the present bell pavilion is a newer timber building in front of it. A hall whose own model is linked replaces the hall drawn by the [Seoul landmark models](../../../game-map/src/world-real/seoul-landmarks.js). Jinyeomun and the Mireuk Buddha keep the models of the [Samseong and COEX district](SAMSEONG-LANDMARKS-CANON.en.md).

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Daeungjeon | Five bays (3.4, 3.5, 4.6, 3.5, 3.4m) by four (3.3m each). Lintel underside 3.8m, top of the plate 4.8m, eaves 6.3m, eave corners 7.7m, middle of the ridge 12m. Dark brown diagonal lattice doors with glass doors, blue door bands and three pictures above each door. On the east side the two front bays are doors and the two rear bays hold paintings in three rows | Grey tiles, blue-green painted wood, paintings with pale violet borders | Three Wikimedia Commons photos |
| Daeungjeon, steps | Seven steps over the full width from the yard, then five steps 9.5m wide in the middle. Two sloping slabs divide the middle flight in three, and drum-shaped stones end it | Light grey granite | Same photos |
| Beopwangnu | Seven bays of 4.2m with four flower-lattice windows, transoms and vents below. The three middle bays have their leaves folded open. On the lower floor the two outer bays on each side are grey brick between white stone pillars, and the three middle bays are a passage. The west wall has pictures above pink plaster | Red columns, green frames, red rafter ends, grey brick | Wikimedia Commons photos, Seoul city news photo (2025) |
| Seonbuldang | Columns 2.5m, a wooden veranda at .2m. The inner walls have paired doors between dark posts and white plaster. The small gables are 4.1m wide and 5.6m high at the top, and the two on the west carry a 卍 | Red columns, white walls, blue-green painted wood | Three Wikimedia Commons photos, aerial photo |
| Jijangjeon | Diagonal lattice doors (three leaves, five in the middle bay) with flower panels. On the west side the two rear bays hold large paintings and the front bay a door. The corner posts stand 1.9m outside the columns | Blue-green doors, red corner posts | Wikimedia Commons photo |
| Yeonggak and Panjeon | Yeonggak has four-leaf grid doors. Panjeon has three- and four-leaf strap lattice doors with lotus panels. The wind boards reach .75m and .95m below the eaves. The sides of Panjeon have red double doors and yellow panels | Red wind boards, blue-green doors | Seoul city news photos (2023), Wikimedia Commons photo |
| Mireukjeon | Stone pillars 2.2m high along the front, stone steps 7.4m wide with lotus-bud posts. Three- and four-leaf grid doors with blue patterns on white panels | Blue-green doors, white stone | Seoul city news photo (2023) |
| Bell pavilion | Columns 2.3m, railing 1m. Five steps lead up through the middle bay. A drum hangs in the right bay and the bell with its striking log in the middle | Timber, bronze | Seoul city news photos (2023, 2025) |
| Yeonhoe Dawon | Wings one bay (3.4m) wide and a main body of three bays (10.3m). Stone pillars 2.5m on the lower floor, a 1m railing with lotus openings. Wing ridge ends 7.7m, middle of the main ridge 6.7m | Blue-green painted wood, red railing, glass windows | Two Wikimedia Commons photos |

Faces without a photo: The west side of Daeungjeon (its gable emblem was left out) and its rear wall except the east end, the east side of Beopwangnu, the east and north walls of Seonbuldang, the rear and east side of Jijangjeon, the rear and west side of Yeonggak, the rear and east side of Mireukjeon, the rear and west side of Panjeon, the rear of the bell pavilion, and the rear and east side of Yeonhoe Dawon. Faces without a photo keep only their doors and panels, with no gable emblem and no wall painting. The two small gables on the east half of Seonbuldang could not be read either and stay empty. The column verses, banners, lanterns, stone pagoda and stone lanterns, and the wooden ramp of the bell pavilion were left out. It was not possible to confirm whether the old 鐘樓 sign still hangs on the front of Yeonhoe Dawon, so it was left out. Bukgeukbojeon, Yeongsanjeon, Simgeomdang and Unhadang keep their present models because no photo shows enough of the outside to measure

Photos and reading: [Daeungjeon, front](https://commons.wikimedia.org/wiki/File:Bongeunsa_1.jpg), [Daeungjeon, east side](https://commons.wikimedia.org/wiki/File:Korea-Seoul-Bongeunsa-01.jpg), [Daeungjeon, paintings on the east wall](https://commons.wikimedia.org/wiki/File:Korea-Seoul-Bongeunsa-14.jpg), [Beopwangnu, south side](https://commons.wikimedia.org/wiki/File:Southern_Side_of_the_Beopwangru_at_Bongeunsa.jpg), [Beopwangnu, sign on the courtyard side](https://commons.wikimedia.org/wiki/File:Epigraph_on_the_Beopwangru_at_Bongeunsa.jpg), [Beopwangnu, west wall](https://commons.wikimedia.org/wiki/File:Korea-Seoul-Bongeunsa-18.jpg), [Seonbuldang, west end](https://commons.wikimedia.org/wiki/File:20170930_홍정희_봉은사선불당_02.jpg), [Seonbuldang, southwest corner](https://commons.wikimedia.org/wiki/File:20160930_홍정희_봉은사선불당_03.jpg), [Seonbuldang, small gable](https://commons.wikimedia.org/wiki/File:Detail_on_the_Seonbuldang_at_Bongeunsa.jpg), [Jijangjeon](https://commons.wikimedia.org/wiki/File:The_Jijangjeon_at_Bongeunsa.jpg), [Panjeon, southeast corner](https://commons.wikimedia.org/wiki/File:Bongeunsa_-_Seoul,_Korea.jpg), [About Panjeon](https://encykorea.aks.ac.kr/Article/E0023988), [Yeonhoe Dawon, front](https://commons.wikimedia.org/wiki/File:Bongeun_Temple,_Seoul.jpg), [Yeonhoe Dawon, southwest corner](https://commons.wikimedia.org/wiki/File:Bongeun_Temple,_Seoul.2.jpg), [Bell pavilion](https://commons.wikimedia.org/wiki/File:Bongeunsa_Seoul_9.jpg), [Yeonggak, Mireukjeon, Panjeon and the bell pavilion in 2023](https://mediahub.seoul.go.kr/archives/2007324), [Courtyard side of Beopwangnu, the bell pavilion and Yeonhoe Dawon in 2025](https://mediahub.seoul.go.kr/archives/2015919)

## Yakhyeon Catholic Church

[Yakhyeon Catholic Church](../../../game-map/src/world-real/factory/models/sights/yakhyeon.js) is a brick church built in 1892 on a hill in Jungnim-dong. A single bell tower stands in the middle of the front, each side wall has a gabled porch near its center, and the sanctuary at the rear folds into three faces. The cameras and sizes were solved together from three photos of the northeast, one of the south side and two of the rear, and the spacing of the buttresses was matched to the aerial photo. The map holds the church and its tower as two buildings, so the old box of the tower is hidden together.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Lower tower | A pointed door in front (1.72m wide, crown at 4.4m) with a petal fanlight, and above it a rose window of twelve petals 2m across, centered at 6.95m. A small window .4m wide on the sides | Red brick, brown wooden door, blue-grey glass | Three Wikimedia Commons photos |
| Tower buttresses | Two at each front corner. They step back once at 5.3m and end at 9m | Red brick | Same photos |
| Bell stage | Paired pointed openings with louvers on all four sides (9.15 to 12.5m). A band at 13.2m, a frieze of black brick brackets from 13.4 to 14.6m, eaves at 15.1m | Red brick, black brick, black louvers | Same photos, Seoul city news photo |
| Spire | A square skirt turns into an octagon. Gabled dormers on four sides, and an iron cross on a round base at 27.5m | Dark grey metal roof, black iron | Same photos |
| Front wall | One window on each side of the tower, a brick band along the gable and a string course at 5.1m. The piers beside the tower rise above the roof to 8.9m and the corner piers to 6.7m, each with a pointed cap | Red brick | Three Wikimedia Commons photos |
| Side windows | Seven on each side (four behind the porch, three in front), 3.01m apart. Round arches 1.52m wide and 2.7m high hold two pointed heads and diamond bars. Brick hoods above, two-step buttresses between | Dark brown frames, tan bars | Three Seoul city news photos |
| Side porches | 3.4m wide, gable at 5.8m. A pair of wooden doors with a petal fanlight inside a pointed arch .45m deep. A small arched window on the side wall towards the rear. A slightly higher gable behind joins the main roof | Red brick, pale wooden doors, granite steps | Three Seoul city news photos |
| Dormers | Two on each side of the roof. Triangular gables 2.6m wide with lattice windows | Dark wood, metal roof | Same photos |
| Sanctuary | Three faces 2.9 to 3.2m wide, eaves at 7.9m. Each has a tall arched window 1.16m wide and 4.6m high behind a pierced white screen. The outer windows have a small cross at the top with leaves and pebbles below, and the middle one has a long cross | White screen, dark glass | Two Seoul city news photos |
| Rear doors | One in the wall on each side of the sanctuary, .92m wide and 2.2m high, with a curved hood and stone steps | Wood, granite | Same photos |

Faces without a photo: The side walls of the porches towards the front (no windows) and the small window on the south side of the tower (hidden by a tree in the Commons photo, so it follows the scale model in the exhibition hall). The round blue ornament above the north porch door and the sign beside it are only partly visible and were left out. The white statue and stone bench at the rear are not part of the building and were left out

Photos and reading: [South side, northwest rear, spire, scale model in the exhibition hall](https://mediahub.seoul.go.kr/archives/2016605), [Rear and southwest](https://mediahub.seoul.go.kr/archives/1244113), [Encyclopedia of Korean Culture](https://encykorea.aks.ac.kr/Article/E0028064), [Bell tower photo 1](https://commons.wikimedia.org/wiki/File:%EC%95%BD%ED%98%84%EC%84%B1%EB%8B%B9_%EC%99%B8%EB%B6%80%EC%9D%98_%EB%AA%A8%EC%8A%B5.jpg), [Bell tower photo 2](https://commons.wikimedia.org/wiki/File:%EC%95%BD%ED%98%84%EC%84%B1%EB%8B%B9_%EC%99%B8%EB%B6%80.jpg), [Front door and rose window](https://commons.wikimedia.org/wiki/File:Archdiocese_of_Seoul_Jungnim-dong_Yakhyeon_Catholic_Church.JPG)

## Saemunan Church

[Saemunan Church](../../../game-map/src/world-real/factory/models/sights/saemunan.js) is a granite building finished in 2019. A single curved stone wall joins the cross tower in the west to the tall wall in the east, and its lower middle is raised as an arch that opens to the plaza. A 13-story education wing and a roof garden stand behind it. The plan and heights were read from the site plan, eight floor plans, four elevations and a section published by the architects, and checked with cameras solved from four street photos and one aerial photo. The map had no new building, only eleven older buildings that have been demolished, so the new outline takes the number of the old church and the other ten are hidden together.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Top of the tower | A viewing deck open at both ends (59 to 80.7m high, 7.1m wide). Its two inner walls bend inward by 1.35m at the middle. The front part of each side has seven bays of horizontal metal slats (12.6m) and the rear part a recessed wall (5m) | Granite, pale blue metal | Elevations, plans of floors 12 and 13, three street photos |
| Lower tower | A window that turns the southeast corner (12.6 to 14.5m). Six rows of strip windows and small square windows on the west side | Dark blue glass | Elevations, southwest and front photos |
| Small windows in the front wall | Thirty-nine, .25 to .6m wide, scattered between 19 and 41m | Bright glass | Each lit window read from the front night photo |
| Inside the arch | A curved glass wall with three pairs of doors. A stone stair and bridge curve up from the plaza to the second floor | Dark glass, concrete parapets | Plans of floors 1 and 2, photo of the arch |
| Roof balconies | Two tiers that step back behind the front wall. Railing tops at 38.7m and 43.1m | Beige panels, glass railings | Site plan, southeast photo |
| East side of the wing | Glass with a dark band at each floor, horizontal and vertical frames .75m proud of the wall, and one bay of dense horizontal fins (33 to 47m). Three stone beams tie the south end to the front wall | Blue glass, grey metal | Elevation, northeast and southeast photos |
| North side | A large window (7.3 by 25.4m) recessed by .9m with a long slot below it. The top of the lower wall to the west rises gently from 38.9 to 42m. A rear door in the middle | Granite, blue glass | Elevation, northeast photo |
| West side | Seven tall narrow windows, a vertical strip of glass between the two blocks, and a glass wall that shelters the roof garden | Granite, blue glass | Elevation, southwest photo |
| Roofs | A roof garden, and a 5m glass parapet around the top of the wing with equipment inside | Wooden deck, metal boxes | Plan of floor 8, section, aerial photos |

Faces without a photo: The rear of the west side, the north door, the west face of the wing and the back of the tower (built from the drawings). The real ground rises more than 3m to the north, but the ground in the map is flat, so the north and west doors were lowered to it. The planters, paving and lamps of the plaza are not part of the building and were left out

Photos and reading: [Drawings and photos](https://www.archdaily.com/923823/saemoonan-church-seoinn-design-group-plus-lee-eunseok), [SPACE magazine](https://vmspace.com/project/project_view.html?base_seq=OTI0), [Seoul Economic Daily on the building](https://www.sedaily.com/article/12568155)

## Youngnak Church, main sanctuary

The [main sanctuary of Youngnak Church](../../../game-map/src/world-real/factory/models/sights/youngnak.js) is a granite church begun in 1949 and finished in May 1950. It has a cross-shaped plan under a red tile roof, with a spired bell tower at the left of the front. Positions and heights were measured with cameras solved together from a front photo and a south photo, and the windows and buttresses of the tower were read from a close-up photo.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Tower windows | Two pointed arches on each face, each with a pair of narrow openings and a round stone carved with a quatrefoil. Nine rows of stone louvers | Pale grey louvers, beige stone | Tower photo, front photo |
| Tower buttresses | Two at each corner. They step back four times and end in a small gable. Crocketed pinnacles stand at the corners of the parapet | Granite, beige coping | Front and south photos |
| Octagonal piers of the front | 2.6m across and 14.8m high. The buttress in front steps back three times and ends in a crocketed pinnacle | Granite | Front photo |
| Porch | 7.9m wide, with two pointed arches (2.0m wide, 3.9m high), three buttresses and a battlemented parapet. White walls and red wooden doors inside | Granite, wood | Front photo |
| South gable wall | 15.7m at the peak. Four pairs of round-headed windows (2.0m wide, from 1.4 to 6.6m) with a pierced stone panel in the middle of each. Three buttresses, and a polygonal pier at each end | Granite, beige stone | South photo |
| Pattern of the south gable | Staggered stones along the gable, a row of upright stones (8.8 to 9.5m), and a circle carved with a cross | Beige stone | South photo |
| Annex north of the front | A low gabled block with an 11m ridge and one square window in front | Granite, red tile | Front photo, aerial photo |
| Front stairs | 19m wide, nine steps, down 1.45m from the porch floor to the east yard | Granite | Front photo |

Faces without a photo: The north side and the chancel in the west. The windows and buttresses of the north arm repeat the south arm, and the circle with the cross and the stone pattern of its gable were left out. The chancel and the northwest annex follow only the roof shapes in the aerial photo and have no windows. The planting bed and cornerstone by the south wall and the lamp by the door were left out. The mission hall and the education hall have no photo of the whole building and keep the shared models

Photos and reading: [Korean Wikipedia, front photo](https://ko.wikipedia.org/wiki/영락교회), [The church from the south](https://commons.wikimedia.org/wiki/File:Young_Nak_Church_2007.jpg), [Bell tower](https://commons.wikimedia.org/wiki/File:Steeple_of_Young_Nak_Church,_Seoul.jpg), [Encyclopedia of Korean Culture](https://encykorea.aks.ac.kr/Article/E0037349), [English Wikipedia](https://en.wikipedia.org/wiki/Youngnak_Presbyterian_Church)

## SaRang Church, Seocho building and bell tower

The [Seocho building of SaRang Church](../../../game-map/src/world-real/factory/models/sights/sarang.js) is a glass building opened in 2013. A 14-storey south tower and an 8-storey north tower are joined by a bridge above the plaza, and a brick bell tower stands on its own in front of the north tower. Storey heights were read from the section drawing published by the designer, and the lean of the walls and the height of the rims were fitted with cameras solved together from an aerial photo, an east photo and a photo from the northeast crossing.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Walls facing the plaza | They lean out toward the plaza as they go down, .172m per metre on the south tower and .157m on the north tower, with closely set vertical fins | Teal glass, grey fins | Section, aerial photo, plaza photos |
| Horizontal louvers | Six or seven rows per storey, from 9.6 to 53m on the south tower and 7.8 to 38.2m on the north tower. Their inner ends follow a curve, and they wrap around the outer ends to the back | Light brown bars | East photo, aerial photo |
| Storey bands and mullions | A white band at each storey, a white mullion every 3.6m and two thin ones between them | White metal, dark metal | Aerial photo, east photo |
| Roof gardens | At the outer ends of both towers. The top of the front glass curves down from 72 to 65.4m on the south and from 49.8 to 41.3m on the north, with a curved glass wall behind | Glass, green ground | Aerial photo, east photo |
| South penthouse | 43m long with a curved top. Light brown lattice walls with one grey panel bay | Brown lattice, grey panels | Aerial photo |
| North penthouse | 30m long, light walls under a roof of dark blue solar panels, with two flagpoles in front | Light panels, dark blue panels | Aerial photo |
| Ground floor | Set back 3.4m under the glass. Windows between square stone piers on the south tower, a glass wall behind round columns on the north tower | Cream stone, dark glass | East photo, aerial photo |
| Middle bay of the bell tower | A 2.5m wide louvered bay that bows outward on each face, with four stone bands following the same curve and a grey panel with nine square holes above | Dark fins, beige stone, grey stone | Read from an enlarged aerial photo |
| Belfry | An open storey from 31.6 to 35.4m, with a railed balcony 1.15m deep on each face | Brick, grey steel railing | Aerial photo, northeast photo |

Faces without a photo: The west side and the rear corner of the south tower. They have only storey bands and glass, with no letters and no louvers. The red mark between the Korean and English names was left out because its shape could not be read. The west and north faces of the bell tower repeat the east and south faces. The world map paving, planting beds and walls, subway entrance roofs, flags and changing banners were left out

Photos and reading: [Section and aerial photo by the designer](https://archinect.com/jaelee/project/sarang-global-ministry-center), [Photo from the east, Masilground](https://anc.masilwide.com/89), [Designboom](https://www.designboom.com/architecture/beck-group-gansam-super-mega-underground-church/), [From the northeast crossing](https://commons.wikimedia.org/wiki/File:사랑의교회(AMJ).jpg), [From the southeast plaza](https://commons.wikimedia.org/wiki/File:Seocho_SaRang_Community_Church.jpg), [English Wikipedia](https://en.wikipedia.org/wiki/SaRang_Community_Church)

## Saenamteo Martyrs’ Shrine, memorial church

The [memorial church of the Saenamteo Martyrs’ Shrine](../../../game-map/src/world-real/factory/models/sights/saenamteo.js) is a Korean style church consecrated in 1987. It has two tiers of tiled roof raised on stone pillars, and at the northeast end three gables meet under a three-storey tower with a cross. The bays, eaves and tower were placed with cameras solved together from a distant southeast photo and photos of the east corner, the northeast forecourt and the north corner.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Bays of the lower storey | A dark brick panel with a white border in each bay. The middle bay on the southeast is a door, and the three middle bays on the northeast are the church entrance | Dark grey brick, white border | East corner photo, forecourt photo |
| Upper windows | A low, wide lattice window 1.3m high in each bay | Dark lattice and glass | East corner photo, forecourt photo |
| Under the eaves | Square flying rafters above round rafters, fanning out at the corners and carried by hip beams | Light brown paint, white ends | North corner photo, close gable photo |
| Gables | 10 to 12m wide on the southeast and northeast, with white tiled walls and cream bargeboards | White tile | Close gable photo |
| Gable emblem | A disc 1.9m across, with a red cross and grey-brown rings inside laurel branches | Stone-coloured rings, dark red | Close gable photo |
| Railings | A cream handrail on closely set stone posts, above a white band with small red crosses | Grey stone, white band | East corner photo, north corner photo |
| Ground floor | Stone pillars that narrow toward the top. Glass walls on the right half of the southeast side and on the northwest, and a recessed wall on the left half of the southeast side | Grey stone, dark glass | Southeast photo, east corner photo, north corner photo |
| Northeast forecourt | 18.6m wide and 6.8m deep, with a 4.2m wide stair at each end and a landing 1.5m high | Grey stone, cream band | Solved from eight railing posts in the north corner photo |
| Statue of Mary | A white stone figure on the forecourt, facing north with both arms held out | White stone | Forecourt photo |

Faces without a photo: The southwest rear side has only the continued bays and brick panels. The southwest and northwest gables have plain white walls with no emblem, and the southwest railing band has no crosses. Pictures and banners hung on the brick panels, the stone basin and planting in the yard, and the patterns on the ground floor glass doors were left out

Photos and reading: [Encyclopedia of Korean Culture (east corner photo)](https://encykorea.aks.ac.kr/Article/E0027439), [Seoul city news (north corner photo)](https://mediahub.seoul.go.kr/archives/1504534), [From the southeast](https://commons.wikimedia.org/wiki/File:Korea_Saenamteo_20140422_23_(13985727523).jpg), [From the northeast forecourt](https://commons.wikimedia.org/wiki/File:Saenamteo_shrine_Seoul.jpeg), [English Wikipedia](https://en.wikipedia.org/wiki/Saenamteo)

## Jeoldusan Martyrs’ Shrine, church and Korean Catholic Martyrs’ Museum

[Jeoldusan Martyrs’ Shrine](../../../game-map/src/world-real/factory/models/sights/jeoldusan.js) was completed in 1967 for the centenary of the 1866 persecution, after a competition won by the architect Lee Hee-tae. A round brick church stands at the end of a rock above the Han River, and past a stone tower the museum continues one level lower, wrapped in colonnades. The places and heights of the three parts were fitted with cameras solved together from three photos of the east lawn, one from below the rock on the south and one from the river.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Museum columns | Five sets of slender square columns in pairs, 5m apart, running from the ground to the underside of the roof with a block under each deck | Light grey concrete | East photos |
| Museum decks | Two levels. Two thin steel lines run between the wide parapet band and the floor slab, and slanted beams carry the corners | Concrete, dark steel | East photos |
| Museum walls | Concrete bands cross the brick walls, with white framed windows in six places on the lower floor | Red brick, white frames | East lawn photo |
| Deck around the church | A ring reaching 3.1m out from the church wall, with paired fins every 36 degrees | Concrete, dark steel lines | Photo from below the rock, river photo |
| Low roof | A flat roof from the church toward the forecourt. A long window high on the west wall and white framed windows low on the east wall | Grey roof, brick | Aerial photo, west photo, east lawn photo |
| Stone facing of the tower | Tall courses of 1.86m and low courses of .92m in turn | Grey stone, light joints | Photo from below the rock |
| Cross | It stands in front of a groove in the narrow river side of the tower, 7.8m high with a 2.3m crossbar | Pale blue green | Photo from below the rock, river photo |
| Rooftop | A low platform with skylights in the middle of the museum roof | Concrete, dark glass | Aerial photo, east photos |

Faces without a photo: The church door and forecourt on the north-northeast, and the back of the museum. The church wall toward the forecourt is plain brick, with no door, relief or letters. The forecourt is a flat floor of the size seen in the aerial photo. Trees on the hill, the east approach, stone walls, statues and the memorial in the grounds were left out. One published photo from across the river does not show the tower, so it was not used for the tower

Photos and reading: [Encyclopedia of Korean Culture](https://encykorea.aks.ac.kr/Article/E0035881), [Paper on the chapel and exhibition hall, Journal of Architectural History](https://koreascience.kr/article/JAKO200029734169413.do), [From below the rock on the south, The Korea Herald](https://www.koreaherald.com/article/3246631), [The museum from the east, The Seoul Guide](https://www.theseoulguide.com/jeoldusan-martyrs-shrine/), [From the east lawn](https://commons.wikimedia.org/wiki/File:Jeoldusan.jpg), [From the Han River side](https://commons.wikimedia.org/wiki/File:Jeoldusan_Martyrs'_Shrine_(절두산_순교성지)_-_panoramio.jpg), [From the west, Time Out Seoul](https://www.timeout.com/seoul/things-to-do/jeoldusan-martyrs-shrine)

## Bethel Chapel, Chungdong First Methodist Church

[Bethel Chapel](../../../game-map/src/world-real/factory/models/sights/chungdong.js) is a red brick church begun in 1895 and dedicated on 26 December 1897, now a national Historic Site. It was first built on a cross plan, and in 1926 aisles were added on both sides to make it rectangular, so the roof is steep in the middle and flattens toward the eaves. Cameras for five photos from the southeast yard, Jeongdong-gil and the south steps were solved together to place the tower, gables and windows.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Belfry | Four louvred openings in two rows on each side, pointed above and square below, with a dark rail between them and two brick ledges beneath | Red brick, grey louvres | Tower photo, southeast yard photo, Jeongdong-gil photo |
| String course | At 9.7m it rises to a point in the middle of each side, with a small arched opening inside | Dark brick | Tower photo, Jeongdong-gil photo |
| Corner pinnacles | The four piers end in small gables, each carrying a two-tiered pointed finial | White | Tower photo |
| Round windows | One each on the southeast and street sides of the tower and one in the front gable, with hexagonal bars | White rim, dark glass | Southeast yard photo, Jeongdong-gil photo |
| Pointed windows | White timber frames with three lights in two rows and small openings in the arch, a brick hood above and a stone sill below | White timber, dark glass | Two southeast photos, Jeongdong-gil photo |
| Doors | Two on the tower, one on the street front and one on each side wall. Double doors under the same arched head as the windows | White timber | Southeast yard photo, Jeongdong-gil photo, northwest lane photo |
| Gables | A stepped brick band across each gable and another following the slopes | Red brick, dark verge boards | Southeast photo, Jeongdong-gil photo, south steps photo |
| Buttresses | They stand in pairs at the corners, with capstones sloping in two steps | Grey brick, buff stone | Two southeast photos, northwest lane photo, south steps photo |
| Gutters | Gutters along the side eaves with pipes running down the walls | Black metal, cream soffit | Southeast photo, northwest lane photo |
| Rear annex | A low gabled room against the back wall of the chancel | Red brick | South steps photo |

Faces without a photo: The northwest wall of the chancel, the northwest half of the back wall, and the back wall of the northwest transept. They are plain brick with no windows or doors. The openings on the northwest side were placed from one photo taken at an angle from the corner of Jeongdong-gil; the three windows of the northwest transept were counted there and given the sizes of the southeast one. The far end of the rear annex is not visible, so it is symmetrical about its ridge. The iron bell frame and pines in the yard and the iron fence on the street were left out

Photos and reading: [Encyclopedia of Korean Culture](https://encykorea.aks.ac.kr/Article/E0050096), [Wikipedia](https://en.wikipedia.org/wiki/Chungdong_First_Methodist_Church), [From the southeast yard](https://commons.wikimedia.org/wiki/File:정동교회_정문방향_사진.jpg), [From the southeast](https://commons.wikimedia.org/wiki/File:Chungdong_church.jpg), [The bell tower](https://commons.wikimedia.org/wiki/File:Jeongdong11.jpg), [The front from Jeongdong-gil](https://commons.wikimedia.org/wiki/File:2009년_흐린_겨울의_정동교회.jpg), [From the south steps](https://commons.wikimedia.org/wiki/File:20160907_정동교회.jpg), [From the lane on the northwest](https://commons.wikimedia.org/wiki/File:2008년_늦가을의_정동교회.jpg)

## The hanok at Danggogae Martyrs’ Shrine

[The hanok](../../../game-map/src/world-real/factory/models/sights/danggogae.js) stands where ten Catholics were martyred in the Gihae persecution. When the district was redeveloped the shrine was rebuilt in 2011 with its church below ground and a hanok and earthen walls around the lawn above. The hanok is an L-shaped tiled house facing the lawn. Cameras for six photos from the west and southwest of the lawn, the inner corner and the south end were solved together to place the posts, windows, eaves and ridges.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Bays | Three on the front of the main wing, one on the west end of the short wing and two on its south side. Each has a pair of windows in the middle with white wall on either side | Dark brown timber, white plaster | Photo from the west of the lawn, main wing photo, inner corner photo |
| Windows | Twelve upright bars with cross bars gathered at the top, middle and bottom | Dark brown timber, window paper | Main wing photo, inner corner photo |
| Above and below the windows | A strip of cream plaster above, a timber panel with square openings below, and white plaster down to the stones | Cream and white plaster, brown timber | Main wing photo, inner corner photo |
| Veranda | It runs from the west end of the short wing round the inner corner to the last post of the main wing, .65m deep and .5m above the platform | Reddish brown timber | Photo from the west, inner corner photo, main wing photo |
| South door | Two plank leaves with two cross rails and a wooden bolt | Dark brown timber | South end photo |
| West gable | Wide verge boards cover most of it, leaving a small triangle of wall with a wooden cross, and two iron straps join the boards | White plaster, brown cross | Photo from the west |
| South gable | A round white plate on a triangle of ochre wall | Ochre plaster, white plate | Photo from the southwest |
| Ridges | Layered tiles on the main, falling and hip ridges, with white plaster and an upright dark tile at each end | Dark grey tile, white plaster | Photo from the west, main wing photo, south end photo |

Faces without a photo: The north side, the east side at the back and the north gable. They have posts and white wall only, with no windows, doors or patterns. Only the left part of the rear bay on the south end is visible, so it is plain wall. The pattern on the round plate of the south gable cannot be read and is left blank. The stone tower gate and brick walls leading to the church below stand on lower ground, but the map ground there is only .5m below the lawn, so they are left out. The white statue of Mary and the earthen walls around the lawn are also left out

Photos and reading: [Korea.net](https://www.korea.net/NewsFocus/HonoraryReporters/view?articleId=173191), [GCatholic](https://gcatholic.org/churches/asia-east/65261), [The lawn and the hanok, 2016](https://apinoyinkorea.blogspot.com/2016/10/catholic-pilgrimage-in-seoul-danggogae.html), [The south end and the main wing, 2016](https://apinoyinkorea.blogspot.com/2019/07/danggogae-martyrs-shrine-in-seoul-and.html), [Korea Tourism Organization photos](https://ontrip.kr/en/travel-guides/details/1935817)

## Armed Forces Central Cathedral

[This church](../../../game-map/src/world-real/factory/models/sights/waegogae.js) of the Catholic Military Ordinariate stands inside the Waegogae shrine. A low green roof covers brick walls folded into eight star points, and a white statue of Christ stands on a six-sided lantern at the centre. A round brick tower rises in the north yard. The aerial photo is masked with a forest pattern because the site is military, so cameras for photos from the north yard and the south shrine yard were solved together to identify which map outline is the church and to measure it.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Round tower | 3.5m across and 12m high. Three upright recesses hold two, three, three and one panes from the top down | Dark brick, frosted and dark coloured glass, stone sills | North yard photo |
| Narrow windows | Three to a wall, .7m wide with pointed heads and a round white plate above | Glass set back .34m, stone sills | North yard photo, south shrine yard photo, tourism photos |
| Terrace | A 3.7m granite wall with a round-headed niche holding Mary and the child, a four-rail balustrade above and three steps in front | Grey granite, stainless steel | North yard photo |
| Doors on the terrace | Two pointed arches on the north wall and two on the northeast wall. The left one on the north wall has a white round frame, a fanlight and two timber leaves | Timber, white frame, green glass | North yard photo |
| Canopies | One runs along both walls above the terrace doors. A curved one covers the lower door beside the tower | Green sheet, dark ribs | North yard photo |
| Lower storey | Red brick to 2.9m on the two northwest walls, with a .6m brown band above | Red brick, brown plaster | North yard photo |
| Timber boards | Level boards to 1m above the ground on the three south walls and 2.4m on the two east walls | Brown timber | South shrine yard photo, tourism photos |
| Lantern and statue | A six-sided lantern, wider at the foot, with a pointed window on each side. A 2.3m Christ with open arms stands on the round base | Dark brown metal, white statue | North yard photo, south shrine yard photo |

Faces without a photo: Four walls on the west and the east wall facing the office building. They are plain brick with no windows or doors. The part joining the tower to the church is hidden behind the tower and is plain wall. The right-hand door on the terrace and the two on the northeast wall are in shade and their bars could not be confirmed. The timber lean-to on the east wall is left out because no photo allows it to be measured. The prayer house, crucifix and memorial stone stand apart from the church and are left out

Photos and reading: [Military Ordinariate, parish page](https://www.gunjong.or.kr/main-parish/detail-page.asp?startRow=&idx=&ChurchMemberGrade=1&org_cd=41110002&keyword=), [Military Ordinariate, Waegogae shrine](https://www.gunjong.or.kr/parish/shrine.asp), [Seoul media hub, 2020](https://mediahub.seoul.go.kr/archives/2000545), [GCatholic](https://gcatholic.org/churches/asia/5110), [Korea Tourism Organization, east wall and hill](https://tong.visitkorea.or.kr/cms/resource/10/3542810_image2_1.jpg), [Korea Tourism Organization, east gate](https://tong.visitkorea.or.kr/cms/resource/07/3542807_image2_1.jpg), [Korea Tourism Organization, prayer house and south wall](https://tong.visitkorea.or.kr/cms/resource/09/3542809_image2_1.jpg)

## Seoul Korea Temple, The Church of Jesus Christ of Latter-day Saints

[This temple](../../../game-map/src/world-real/factory/models/sights/lds-temple.js) stands on a hill in Changcheon-dong, Seodaemun-gu, and was dedicated in 1985. Granite walls meet in a V at the front and the back, and six white spires rise around the building. A golden angel blowing a trumpet stands on the front spire, and there is no cross. Cameras for five photos taken from the forecourt, the entrance side and the left were solved together to measure it. Published figures give the front spire as 34m, but the photos, scaled to the width of the map outline, put the top of the angel at 22.5m. The model uses the measured height.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Front spire | A square base in three tiers, narrower toward the top, with a band of black tile round each tier. The 8.5m white spire above it is wrapped in four layers of pointed leaves, one on each corner | Granite, black tile, white metal | Forecourt photo, spire photo |
| Angel | A figure on a golden ball, blowing a trumpet toward the front. It is 2.6m from the ball to the head, with the left arm lowered behind | Gold | Entrance photo, spire photo |
| Lettering | The middle tier carries the name of the church and "한국 서울 성전" on the left face, and "주님께 거룩함 / 주님의 집" on the right face | Raised gold letters | Entrance photo, spire photo |
| Front V walls | Three round-headed recesses 5.5m, 6.1m and 6.8m high between four thin piers, under a sloping coping. The left wall has two .9m windows at the foot | Granite, dark glass | Forecourt photo, left front photo |
| Glass slit at the front edge | The meeting of the two walls is cut to a six-sided head, with dark glass in a .9m slit | Granite, black glass | Entrance photo, left front photo |
| Left side wall | Flat brackets slope out of the wall every 1.2m from 2m above the ground and carry round arches, with two level bands above | Granite | Left side photo |
| Side spires | A 5.4m base and an 11m white spire at each corner, with one band of tile and no angel | Granite, black tile, white metal | Forecourt photo, left front photo |
| Entrance | A 3.6m barrel roof reaches forward on two round columns. Its front rim is made of eleven granite plates. The glass doors have six level bars and a fanlight above, between 2.9m walls capped with tile | Stainless steel, glass, granite | Forecourt photo, entrance photo |

Faces without a photo: The V walls at the back, the base of the rear spire, the bases of the two rear corner spires, and the right side wall. The rear walls have no recesses, windows or slit, and the rear spire has no lettering or angel. The rear base is given three tiers because its top height and outline match the front. The brackets and arches on the right side repeat the left. The two rear faces of the entrance wall are plain. The carved stone bowl, the flagpole and the sign on the garden wall stand apart from the building and are left out

Photos and reading: [Seoul Korea Temple photographs](https://churchofjesuschristtemples.org/seoul-korea-temple/photographs/), [Seoul Korea Temple](https://churchofjesuschristtemples.org/seoul-korea-temple/), [Wikipedia, Seoul Korea Temple](https://en.wikipedia.org/wiki/Seoul_Korea_Temple), [Church News, Seoul Korea Temple](https://www.thechurchnews.com/almanac/temples/seoul-korea), [Forecourt photo](https://churchofjesuschristtemples.org/assets/img/temples/seoul-korea-temple/seoul-korea-temple-63798.jpg), [Entrance photo](https://churchofjesuschristtemples.org/assets/img/temples/seoul-korea-temple/seoul-korea-temple-46603.jpg), [Left front photo](https://churchofjesuschristtemples.org/assets/img/temples/seoul-korea-temple/seoul-korea-temple-63795.jpg), [Left side photo](https://churchofjesuschristtemples.org/assets/img/temples/seoul-korea-temple/seoul-korea-temple-22308.jpg), [Spire photo from the left front](https://churchofjesuschristtemples.org/assets/img/temples/seoul-korea-temple/seoul-korea-temple-63796.jpg)

## Won Buddhism Sotaesan Memorial Hall

[This hall](../../../game-map/src/world-real/factory/models/sights/sotaesan.js) of Won Buddhism opened in 2019 beside the Han River in Heukseok-dong, Dongjak-gu. A ten-storey office block stands on round columns, with a round religious hall shaped like a cauldron to the northeast. A red terracotta ramp curves from the main door up to the roof of the low base. A golden circle, the Il-Won-Sang, hangs on the front and the back of the office block. There is no cross or bell tower. Cameras for four photos, taken from the southern sky, the main door, the hall entrance and the hall roof, were solved and matched to the aerial photo to measure it.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Office side wall | The southeast wall. Sixteen upright window rows 1.1m wide alternate light and dark panels on each floor, with a level bar every .6m in front | Grey-brown panel, reddish terracotta bars | Southern sky photo, hall roof photo |
| Office front and back | The southwest front and the northeast back. Dark glass and pale green bands alternate on each floor, and a frame of level bars stands in the middle. The top floor at the front and the top two at the back are open to the air | Glass, dark brown bars | Southern sky photo, hall roof photo |
| Il-Won-Sang | A ring 4.3m across at the upper right of both the front and the back | Golden metal | Southern sky photo, hall roof photo |
| Columns and underside | Ten round columns 1.3m across. The underside is 8.6m above the ground and rises to 12.5m toward the back | Grey panel, brown ribs | Southern sky photo, main door photo |
| Main door | An 8.4m canopy in front of a round glass wall 26.6m across, with "원불교소태산기념관" on its edge | Glass, grey panel, dark letters | Main door photo |
| Ramp | Curves up below the office block on a 22m radius, with pairs of level grooves in the outer wall | Red terracotta, stone paving | Southern sky photo, hall entrance photo |
| Religious hall | A round wall that narrows toward the foot, clad in fifty-six rows of diamond plates. A double wall encloses the roof court | Grey metal plate | Southern sky photo, hall entrance photo |
| Hall entrance | A 7m glass wall under a red beam, and a canopy on two posts with "원불교 서울교구청" on its edge | Red terracotta, glass, light letters | Hall entrance photo |
| Northeast block | A low block behind the hall with two windows in its southeast wall | Cream stone | Southern sky photo |

Faces without a photo: The northwest wall of the office block, the lowest four floors of its northeast side, the back of the round glass wall and the inner wall of the terrace below it, the north and northwest walls of the base, the two rear faces of the northeast block, and the walls of the box on the base roof. The level bars on the northwest office wall are visible at its corners, and its windows repeat the southeast side. The base, the northeast block and the roof box are plain walls with no windows or doors. Four more letters follow "원불교 서울교구청" on the hall canopy but could not be read and are left out. The shop signs on the ground floor are left out

Photos and reading: [Won Buddhism News, view from the southern sky, 2019](https://www.wonnews.co.kr/news/articleView.html?idxno=204273), [Won Buddhism News, roof of the religious hall, 2019](https://www.wonnews.co.kr/news/articleView.html?idxno=204352), [Won Buddhism News, main door, 2020](https://www.wonnews.co.kr/news/articleView.html?idxno=300801), [Won Buddhism News, south street and floor counts, 2019](https://www.wonnews.co.kr/news/articleView.html?idxno=203264), [Won Buddhism News, cladding of the religious hall, 2019](https://www.wonnews.co.kr/news/articleView.html?idxno=202341), [Ticket agency, entrance to the religious hall](https://feverup.com/en/seoul/venue/won-buddhism-sotaesan-memorial-hall)

## Yoido Full Gospel Church education buildings

[These two buildings](../../../game-map/src/world-real/factory/models/sights/yeouido-annex.js) stand southeast of the main sanctuary. Education Building 1 has ten storeys, with strip windows running between upright red fins. Education Building 2, across the lane, has thirteen storeys with rows of square-cut windows. Neither has a cross or a bell tower. Camera positions for 360-degree photos taken at five spots on the church website were solved and matched to the map outlines to measure them.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Building 1 fins | One every 3.53m on the lane side and the river side, .34m wide, standing .7m off the wall | Red brick | Gate photo, sanctuary forecourt photo |
| Building 1 strip windows | Between the fins on each floor, 1.32m high, with 3.34m between floors and three panes to a bay | Dark frame, glass | Gate photo, photo from Building 2, sanctuary forecourt photo |
| Building 1 rim beam | A beam 2.35m high, a .3m gap, then a wall panel 2.2m high. On the right half of the lane side the sky shows through the gap | Red brick | Gate photo, photo from Building 2 |
| Building 1 stair tower | 6.5m wide, 2.3m off the wall, with ten windows in front and nine narrow ones on the left side | Red brick | Gate photo |
| Building 1 gate | A frame 7.9m wide and 6m high with eleven steps in two flights, and gold letters "교육관(Ⅰ)" and "EDUCATION BUILDING Ⅰ" | Granite, glass | Gate photo |
| Building 2 windows | Twenty-four across the front and the back, four on each side of the end towers, in eleven rows. Each is .86m wide. The lowest three rows and the top row are about 2.5m high, the others 1.5m | Dark frame, glass | Gate photo, Vision Center roof photo, photo from Building 1 |
| Building 2 tiled wall | An upright joint between every pair of windows and a level joint at every floor | Orange brick tile | Gate photo, Vision Center roof photo |
| Building 2 end towers | Walls with no windows. The middle block stands .8m further out, with a dark groove where the blocks meet | Brick tile | Photo from Building 1 |
| Building 2 lower floors | A glass wall behind columns 7.25m apart. On the lane beside the Vision Center the wall is brick up to 4.6m, with windows and air-conditioning units above | Maroon granite, glass, brick tile | Gate photo, Vision Center lane photo |
| Building 2 gate | A white frame 16m wide and 5.6m high and a canopy with a curved front. The church emblem and the blue letters "여의도순복음교회 제2교육관" stand on the canopy | White metal panel, glass | Gate photo |

Faces without a photo: The southwest and northeast end walls of Building 1, the right side of its stair tower and the walls of its roof room are plain, with no windows or doors. Only the two southwest bays of the river side of Building 1 are in a photo, from the second to the eighth floor, so the other bays and the rim beam repeat the lane side. The southeast end of Building 2 has no photo either, and its windows and tower repeat the northwest end. The shop signs on the ground floor are left out

Photos and reading: [Yoido Full Gospel Church website, 360-degree photos](https://mv.fgtv.com/)

## Yoido Full Gospel Church mission and vision centers

[These three buildings](../../../game-map/src/world-real/factory/models/sights/yeouido-centers.js) stand side by side along the main road. The World Mission Center, in pink granite, and the Youngsan Welfare Center, in cream tile, share one outline on the map and are built as one model. The red-brick Vision Center is a separate model. None of them has a rooftop cross or a bell tower. Camera positions for 360-degree photos taken at six spots on the church website were solved and matched to the map outlines to measure them.

| Part | Size | Finish | Basis |
| --- | --- | --- | --- |
| Mission Center windows | Square-cut windows 2.15m wide and 2.27m high, with 3.49m between floors. A 4.5m strip of glass runs up the middle of the front from the third floor to the eleventh | Dark frame, sky-blue glass | Mission Center gate photo, Welfare Center photos |
| Mission Center stone bands | Six half-round bands standing .42m off the wall circle every side. The lettering sits between the lowest two | Pink granite | Mission Center gate photo, Welfare Center photos, Vision Center lane photo |
| Mission Center entrance | A recessed porch, three piers and four steps, with gold letters "여의도순복음교회세계선교센터" and "YOIDO FULL GOSPEL CHURCH ADMINISTRATION & WORLD MISSION CENTER" | Granite, glass | Mission Center gate photo |
| Mission Center forecourt | Planters on both sides, three flagpoles and a pear-shaped bronze sculpture with a hole in its side | Granite, bronze, metal | Mission Center gate photo, Welfare Center photos |
| Mission Center rear wing end | The ground floor is open behind two piers through to the back yard, with a wall of large tiles 2.1m in | Granite, light brown tile | Vision Center lane photo |
| Welfare Center front | Eleven upright strips of glass 1.24m wide from the second floor to the tenth, with a level joint at every floor | Cream tile, dark frame, glass | Welfare Center photos |
| Welfare Center entrance | A glass wall set back 1.5m, the oval church emblem, and gold letters "여의도순복음교회 영산복지센터" and "YOIDO FULL GOSPEL CHURCH YOUNGSAN WELFARE CENTER" | Glass, concrete, teal panel | Welfare Center photos |
| Vision Center window frames | The front has windows in six columns and five rows. Fourteen of them have a pale brick frame .24m wide, and together these form a cross | Pale brick | Vision Center gate photo |
| Vision Center upper floors | Six narrow windows 5.6m high at the top. The left edge of the front wall leans out 1.4m as it rises | Red brick | Vision Center gate photo, lane photo |
| Vision Center ground floor | A band of glass set back 1.5m behind round columns 1m across. The gate sign reads "VISION CENTER" and the lane door sign reads "여의도순복음어린이집" | Glass, granite, brick | Vision Center gate photo, lane photo |
| Vision Center roof | A teal and sand floor with three mounds, three planters, and a brick block with brown awnings at the back | Rubber floor, red brick | Vision Center roof photo |

Faces without a photo: The back of the Mission Center (northwest) and its rear right wall have no photo, so their windows and bands repeat the front of the rear wing. The sides and back of the Welfare Center, the northeast and back walls of the Vision Center and the outer wall of its top two floors on the lane side are plain, with no windows. The pattern on the small square reliefs between the stone bands could not be read, so they are blank panels. Two small lines at the right end of the Vision Center sign could not be read either and are left out. The banners and notice boards inside the porch are left out

Photos and reading: [Yoido Full Gospel Church website, 360-degree photos](https://mv.fgtv.com/)
