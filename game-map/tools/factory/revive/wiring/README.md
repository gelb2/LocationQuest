# 잠실 연결 (M1·run이 적용)

[안내](../../../../../CANONICAL.md#문서-등급) · [PRD](../../../../../PRD.md) · [지형 데이터 정본](../../../../../design/TERRAIN-DATA-CANON.md)

- `seoul-landmarks.patch`: `seoul-landmarks.js`에 잠실 두 모형(`lotte-tower.js`, `jamsil-landmarks.js`)을 등록하는 변경. 남산 대조 기록이 이 파일을 해시로 잡고 있어 커밋하지 않았다.
- `regions.patch`: `regions.json`에 구역 `jamsil`·`olympic`·`stadium`을 더하는 변경. 조각과 구역 자료를 만든 뒤에 넣는다.
- `landmarks-jamsil.json`: `geodata/cities/seoul/landmarks/jamsil.json`에 들어갈 명소 23줄.
- 구역 자료 만드는 명령(작업 폴더에서 실행한 그대로):
  1. `LQ_CITY=seoul collect_city.py <raw> --bbox 127.06 37.495 127.13 37.53 --cache <terrain-cache>`
  2. `osm_tiles.py seoul-261211.osm.pbf <raw> --only=-3_3,…,0_6,-6_3,…,-4_5 --day 2026-12-11`
  3. `build_tiles.py <raw> --day 2026-12-11 --output <out> --cache <terrain-cache> --only=… --jobs 2` (조각 16+9개)
  4. 조각을 `game-map/public/cities/seoul/tiles/`에 복사하고 `index.json`의 `tiles`에 합친다
  5. `LQ_CITY=seoul node game-map/tools/geography/regions_from_tiles.mjs jamsil olympic stadium`
