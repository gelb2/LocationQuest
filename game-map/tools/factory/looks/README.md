# 명소 사진 단계

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · [서울 명소 규칙](../../../../records/SEOUL-LANDMARK-RULES-20261219.md)

명령 하나로 구역의 명소마다 사진을 찾고 보고 모형의 생김새를 채운 뒤 사진과 대조한다. 사람 손이 필요 없고 중간에 멈춰도 이어서 한다.

```
node tools/factory/looks/run.mjs --zone cheongnyangni [--limit N] [--only 명소id,건물키] [--rounds 3] [--fresh]
node --test tools/factory/looks/test/looks.test.mjs
```

실행기에서는 `run/modules.json`의 `looks` 단계가 `landmarks` 뒤, 명소 모형(`agents`) 앞에서 부른다. 사진이 없는 명소는 막지 않고 이름을 출력하며, 빈 항목이나 모형 없는 명소가 있을 때만 종료 코드가 0이 아니다.

## 폴백 사다리
명소마다, 항목마다(벽 재료, 벽 색, 창 모양·수, 층수·높이, 1층, 지붕, 출입구, 간판, 특징 부위) 위에서부터 내려가고, 한 단계에서 나온 항목은 채우고 빈 항목만 다음 단계로 간다.

| 단계 | 출처 | 파일 |
| --- | --- | --- |
| 1 | 그 건물의 정면 사진 | `find.mjs` `webfind.mjs` → `read.mjs` |
| 2 | 그 건물의 다른 사진(옆·뒤·멀리·배경·조감도) | 같은 읽기 호출이 사진 역할로 나눈다 |
| 3 | 같은 단지·캠퍼스·기관 건물의 사진 | `ladder.mjs` `fromGroup` |
| 4 | 항공 사진(브이월드 타일) | `aerial.py` → `read.mjs` `readAerial`, 지붕색은 `landmarks/roofs.py` |
| 5 | 정본 기록: 국토교통부·브이월드(건축물대장 표제부, GIS건물통합정보), 서울시 열린데이터광장, 국토지리정보원, 도로명주소(건물·출입구), 상가 업종 | `ladder.mjs` `fromLedger` |
| 6 | 1~4단계에서 확인된 가까운 비슷한 명소의 값 | `ladder.mjs` `fromNeighbors` |
| 7 | 종류 클래스의 값 | `ladder.mjs` `fromClass` |

1~4단계는 실제로 본 것이고 5~7단계는 기록이다. 다시 돌리면 5~7단계로 채운 항목부터 이름을 바꿔(옛 이름·건물 대장 이름·영문·기관 이름) 1단계를 새로 시도한다.

## 사진 출처 차례(`find.mjs`)
기존 캐시 → 위키데이터 P18(구역 좌표 상자 SPARQL 한 번) → 위키미디어 공용(좌표·이름·분류) → 한국어 위키백과 대표 사진 → KartaView(api.kartaview.org)·Panoramax(건물 앞 8~90m에서 건물 쪽을 보는 사진) → 기관 공식 누리집(`official-links.json`, 위키데이터 공식 누리집의 전경·시설 쪽 큰 사진) → `webfind.mjs`(WebSearch·WebFetch만 받은 호출, 5곳씩). 같은 호스트는 1초에 한 번, 429면 Retry-After만큼 쉬고, 응답은 캐시한다. robots.txt가 막은 곳, 로그인·캡차가 있는 곳은 넘어간다. 카카오·네이버·구글 거리뷰, 브이월드 3D, 에스맵 3D, 서울시 미디어허브 검색(robots.txt가 막음)은 쓰지 않는다. 사진은 캐시(`F/looks/<명소id>/`)에만 두고 저장소에 넣지 않는다.

## 산출물(`F/looks/`)
- `<구역>.looks.json`: 건물키마다 생김새. `landmarks/instances.mjs`가 `landmarks/looks.json` 위에 덮어 읽는다.
- `<구역>.record.json`: 명소마다 항목별 값과 단계, 자료 주소, 사진 이용허락(서버 기록용).
- `<구역>.json`: 결과 표(상태, 항목 × 단계 표, 출처별 사진 수, 호출 수, 사진 없는 건물).
- `<구역>-sheet.jpg`: 사진 | 모형 대조 그림 한 장.
- `<구역>.links.json`: 사진의 층수로 걸러 바로잡은 건물 연결(`instances.mjs`가 읽는다).
- `<구역>.state.json`: 이어 하기 상태.

## 특징 부위
클래스 공통 모양으로 안 되는 부위는 look의 `extra`(부품 60개 이하)로 적는다. 좌표는 건물 정면 기준이다(u: 정면 왼쪽 끝에서 오른쪽 m, y: 바닥에서 위 m, w: 벽에서 바깥 m). op는 bevel·rod·ball·turn·loft·wall이고 `models/landmark.js`의 `extras()`가 그린다. 삼각형 6만 개 한도는 `partsModel`이 막는다.
