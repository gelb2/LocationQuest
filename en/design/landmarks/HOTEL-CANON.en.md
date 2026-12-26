# Five-star hotel models in Seoul

[Canonical index](../../CANONICAL.en.md) · [Korean original](../../../design/landmarks/HOTEL-CANON.md)

2026-12-27. Dimensions, colours and sources for the dedicated models of Seoul's five-star hotels. The list is the 35 five-star hotels in Seoul shown on the [hotel rating register](https://www.hotelrating.or.kr/hotel) on 2026-12-27.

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
