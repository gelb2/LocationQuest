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
