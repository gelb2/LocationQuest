# 명소 사진 단계

[안내](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · 정본: [명소 명단과 참고자료](../../../../design/FACTORY-TOOLS-CANON.md#명소-명단과-참고자료)

기본 명령은 보관한 사진·출처와 지금 건물의 연결, 대장, 외곽, 모형을 다시 대조한다. 다른 모델이나 웹을 자동으로 부르지 않는다. 외부 수집은 별도 실행으로 분리한다.

```sh
node tools/factory/looks/run.mjs --zone cheongnyangni
node tools/factory/looks/run.mjs --zone cheongnyangni --limit 5
node --test tools/factory/looks/test/*.test.mjs
```

실행기는 건물 번호를 이은 뒤 사진 단계를 거쳐 명소 모형을 만든다. 미연결, 연결 의심, 불일치, 항목별 대조 누락, 원본·모형·촬영 그림의 해시 불일치가 남으면 실패한다. 같은 단지나 비슷한 건물의 값으로 원본 대조를 대신하지 않는다. `--only`와 `--limit`은 일부만 따로 검사한다. 수집기는 `--collect`와 `LQ_FACTORY_ALLOW_CLAUDE=1`을 함께 지정해야 외부 모델을 호출한다. 수집을 마쳐도 같은 대조 절차를 통과해야 한다.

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

다른 건물이나 종류에서 빌린 값은 추정으로 구분한다. 건물 고유 번호와 외관이 맞는 사진, 그때 렌더링한 모형, 나란히 찍은 대조 그림, 항목별 판정이 모여야 실물과 맞았다고 판정한다. 전용 수작업 모형은 별도로 집계한다.

## 사진 출처 차례(`find.mjs`)
기존 캐시 → 위키데이터 P18(구역 좌표 상자 SPARQL 한 번) → 위키미디어 공용(좌표·이름·분류) → 한국어 위키백과 대표 사진 → KartaView(api.kartaview.org)·Panoramax(건물 앞 8~90m에서 건물 쪽을 보는 사진) → 기관 공식 누리집(`official-links.json`, 위키데이터 공식 누리집의 전경·시설 쪽 큰 사진) → `webfind.mjs`(WebSearch·WebFetch만 받은 호출, 5곳씩). 같은 호스트는 1초에 한 번, 429면 Retry-After만큼 쉬고, 응답은 캐시한다. robots.txt가 막은 곳, 로그인·캡차가 있는 곳은 넘어간다. 카카오·네이버·구글 거리뷰, 브이월드 3D, 에스맵 3D, 서울시 미디어허브 검색(robots.txt가 막음)은 쓰지 않는다. 사진은 캐시(`F/looks/<명소id>/`)에만 두고 저장소에 넣지 않는다.

## 산출물(`F/looks/`)
- `reviews/<구역>.json`에는 구역의 전체 판정과 입력 파일 해시, 건물마다 자료 단계와 실패 이유를 적는다. 부분 결과는 `.sample.json`으로 구분한다.
- 기존 `<구역>.looks.json`에는 반려된 값이 섞여 있어 적용하지 않는다.
- `<구역>.record.json`: 명소마다 항목별 값과 단계, 자료 주소, 사진 이용허락(서버 기록용).
- `<구역>.json`: 결과 표(상태, 항목 × 단계 표, 출처별 사진 수, 호출 수, 사진 없는 건물).
- `<구역>-sheet.jpg`: 사진 | 모형 대조 그림 한 장.
- `<구역>.suspect.json`은 다시 살펴볼 건물 연결이다.
- `<구역>.state.json`: 이어 하기 상태.

## 특징 부위
클래스 공통 모양으로 안 되는 부위는 look의 `extra`(부품 60개 이하)로 적는다. 좌표는 건물 정면 기준이다(u: 정면 왼쪽 끝에서 오른쪽 m, y: 바닥에서 위 m, w: 벽에서 바깥 m). op는 bevel·rod·ball·turn·loft·wall이고 `models/landmark.js`의 `extras()`가 그린다. 삼각형 6만 개 한도는 `partsModel`이 막는다.
