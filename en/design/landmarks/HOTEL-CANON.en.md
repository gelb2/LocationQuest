# Five-star hotel models in Seoul

[안내](../../../CANONICAL.md#문서-등급) · [PRD](../../../PRD.md) · English translation · [한국어 원문](../../../design/landmarks/HOTEL-CANON.md)

Dedicated models are built for Seoul's 35 five-star hotels. The list was checked on 2026-12-27. The dimensions and colours of each model are checked against the sources for that building. [Hotel rating register](https://www.hotelrating.or.kr/hotel)

## Parts

The [hotel parts file](../../../game-map/src/world-real/factory/models/sights/parts-hotel.js) holds only what repeats from hotel to hotel. Plan, storeys, height, colour, window proportions and signs are set for each hotel.

| Part | What it builds | Values |
| --- | --- | --- |
| `sides` `wall` `inset` `arc` | A wall frame for each side of an outline, an inset outline, points of a curved wall | Model coordinates [x, z] |
| `grid` | A wall of windows repeated by bay and storey | Bays, storey height, window width and height, recess, panes, pier and band finishes |
| `glazed` | A glass wall with storey bands | Bays, storey height, band height, projecting mullions |
| `belt` `plain` `block` | String courses, blank walls, metal boxes | Wall coordinates |
| `roof` `helipad` | A flat roof with a parapet, a rooftop helipad | Deck height, parapet height |
| `canopy` `shopfront` | Entrance canopy and columns, ground-floor glass and doors | Width, depth, door positions |
| `sign` | The name on the outer wall | Centre, letter height, colour |

`grid` does not cut a hole for each window. It stands piers between bays and bands between storeys and sets the glass behind them, so every window is recessed. Four sides of a 30 by 15 m, 12-storey block take 2,176 triangles. The far model draws one strip of glass per storey on the same walls in 56 triangles.

## The Plaza

A 22-storey hotel standing like a folding screen on the south side of Seoul Plaza. It opened in 1976 and its walls were refitted in 2010. The model shows the 2010 exterior.

- Site: VWorld building 11140000107560, tile -13_-1, base 30 m. The front faces north to Seoul Plaza. The model origin is the lower east end of the front and x runs west.
- Size: 96 m front, 15 m deep, 86.7 m at the highest point ([Seoul Economic Daily, 2016](https://www.sedaily.com/article/11451755)). The building register gives 87.0 m.

| Part | Shape and size | Source |
|---|---|---|
| Room wall | Fourteen 3.9 m bays, one folded bay, five bays turned by 16 degrees. Two narrow faces at the east end, one at the west end. Sixteen rows at 2.98 m, from 20.5 to 69.3 m. The lower eight and upper eight rows are 1 m further apart | [Commons photo, April 2025](https://commons.wikimedia.org/wiki/File:Seoul_Plaza_under_renovation_in_April_2025.jpg) |
| Windows | 1.8 x 1.6 m, three panes with white curtains, set 0.9 m behind the ridges between bays. Four panels around each window form a square frustum. The top row is dark openings | Same photo |
| Panel colour | Grey brown, red:green:blue 1.03:1:0.93 in the daylight photo. It reads as bronze, gold or beige depending on the angle | Same photo, [Etoday, 2010](https://www.etoday.co.kr/news/view/374027) |
| Lounge | Light parapet 69.3 to 71.0 m, black glass set back 1.2 m from 71.0 to 74.0 m | Same photo |
| Sign band | 74.0 to 82.3 m, three rows of metal panels. THE PLAZA in 1.6 m silver-grey letters on the left. The logo at the right end is left out | Same photo, [hotel website](https://www.hoteltheplaza.com/kr/) |
| Lower floors | Four dark green tile bands (3.9 to 5.7, 8.4 to 10.2, 12.3 to 14.2, 17.2 to 19.2 m) with recessed glass between. The lower two project further and form the parapet of the third-floor garden | Hotel website, Etoday |
| Second-floor wall | Beige panel with rounded openings between the two bands. The 26 openings on the front were traced from the photo. Those on the turned and east faces match only in size and number | Seoul Economic Daily |
| Ground floor | Driveway under the overhang, six green columns, glass wall behind, brick block at the east, dark glass and a pale stone pier at the west | Hotel website, Etoday |
| End shafts | Dark brown horizontal ribs. One at the east, 84.5 m. Two at the west, 77.8 m (upper block 81.4 m) and 84.8 m | Commons photo, April 2025, [Commons photo](https://commons.wikimedia.org/wiki/File:Jeong-dong,_Jung-gu,_Seoul,_South_Korea_-_panoramio_(1).jpg) |
| Roof | 10.6 m helipad at the east, plant room with a sloping front (87.4 m), three chillers, a 91.5 m chimney | VWorld aerial photograph, hotel website |
| Rear, west side | No photo. Left as walls without windows | |

Heights and bays were measured by fitting a camera to the windows and bands in four photographs of the front. Window positions agree to about one pixel. The front-to-back position differed by up to 3 m between the map outline, the aerial photograph and the photo measurements, so the model uses a value between them.

The entrance soffit sits 45 mm above the bottom of the green tile band. The glass doors meet the stone at floor level. The helipad stands 5 cm above the roof deck.

The near model has 10,982 triangles and the far model 1,366.
