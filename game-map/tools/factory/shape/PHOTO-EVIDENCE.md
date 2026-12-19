# 사진 근거: 외벽 규칙과 주택 비율

[기록](../../../../CANONICAL.md#문서-등급) · [PRD](../../../../PRD.md) · [병렬 작업 지침](../../../../.agents/team/BRIEF.md)

Wikimedia Commons에서 청량리·휘경·회기·이문·용답 일대(청량리역 중심 반경 약 3km)에 위치가 붙은 사진 가운데 건물 벽이 보이는 14장을 내려받아 직접 보고 센 결과다. 원본과 한 장에 모은 그림은 `F/shape/photos/`(`evidence-sheet.jpg`)에 있고, 파일마다 쪽 주소·촬영자·사용 허락은 `F/shape/photos/credits.json`에 있다. 거리 전체를 훑은 표본이 아니라 찾은 사진이 이만큼이다. Mapillary·카카오 로드뷰 같은 거리 사진은 계정 없이 받을 수 없어 쓰지 못했다.

## 본 것

| 파일(`F/shape/photos/`) | 어디 | 벽에서 본 것 | 쓴 곳 |
| --- | --- | --- | --- |
| `cheongnyangni-588-street-shops.jpg` | 답십리로 청량리 시장 쪽 | 연한 녹색 1층 상가 줄(유리 앞면, 녹색 차양), 흰 4층 건물, 주황 벽돌 여관 | 근생 후보 1·26(타일), 시장 차양 |
| `cheongnyangni-produce-market-concrete.jpg` | 청량리 청과시장 | 낡은 회색 노출 콘크리트 3층 긴 건물, 천막 차양 | 시장·판매 후보 20(concrete-old), 차양은 시장에만 |
| `emart24-cheongnyangni-long-brick.jpg` | 청량리 상가 | 회색 롱벽돌 2층 신축 | 2010년 이후 근생 후보 12(brick-long-white), 13 |
| `cheongnyangni-lotte-granite-metal.jpg` | 청량리역 롯데백화점 | 짙은 화강석 기단 + 흰 금속 패널 상부 | 역사 후보 25·32 |
| `cheongnyangni-station-curtain-wall.jpg` | 청량리역사 | 청록 커튼월, 철골 차양, 화강석 계단 | 역사 후보 40·39, 입구 canopy |
| `cheongnyangni-exit3-tile-stainless.jpg` | 지하철 3번 출구 | 크림색 타일, 스테인리스 지붕, 회색 콘크리트 옹벽 | 역 출입구 후보 26·1·32·20 |
| `cheongnyangni-dong-center-white-tile.jpg` | 청량리동 주민센터 | 흰 소형 타일 전면, 옆 건물은 분홍 회색 타일 | 관공서·소형 공공 후보(타일), 연립 후보 26 |
| `hoegi-dong-center-cream-tile.jpg` | 회기동 주민센터 | 크림색 타일 2층, 옆 건물은 회백색 | 같은 근거 |
| `hillside-housing-a.jpg`, `hillside-housing-b.jpg` | 한국외대 앞 비탈 주택가 | 아래 표 | 주택 후보(5번 줄, 4번 줄) |
| `yongdap-center-gray.jpg` | 용답동 주민센터 | 회색 미장 3층 | 30(render-gray) |
| `kyunghee-school-gray-stucco.jpg` | 경희중고 | 회색 미장 5층 띠창 | 30, 교육 후보 |
| `hufs-stone-hall.jpg` | 한국외대 | 크림색 석재 마감 고전식 건물, 기둥 | 대학 후보 22·24·21(8u 줄) |
| `chamsari-gil-glass-commercial.jpg` | 고려대 앞 참살이길 | 연한 청록 유리 상가, 베이지 타일, 붉은 벽돌 탑 | 7(glass-light) |

## 주택가 비율

`hillside-housing-a`, `hillside-housing-b`에서 알아볼 수 있는 주택 22채(앞 사진 7채, 뒤 사진 15채)의 벽을 세었다.

| 벽 | 채수 | 비율 |
| --- | ---: | ---: |
| 붉은·갈색 벽돌(기와 지붕이 많음) | 11 | 50% |
| 회색·베이지 미장(모르타르, 칠한 블록) | 9 | 41% |
| 흰 타일 또는 석재 무늬 패널(5층 빌라 1, 흰 타일 1) | 2 | 9% |

멀리서 찍은 사진이라 드라이비트와 모르타르 미장, 칠한 블록은 가를 수 없어 미장 계열로 합쳤다. 화강석은 5층 빌라 한 채의 큰 석재 무늬 패널만 보였다.

규칙이 청량리 단독·다가구주택 32,953채에 낸 결과(F/shape 판):

| 계열 | 결과 | 사진 |
| --- | ---: | ---: |
| 벽돌(brick, long-brick) | 50.6% | 50% |
| 미장 계열(stucco, stucco-line, block, concrete) | 32.1% | 41% |
| 타일(mosaic, tile) | 14.8% | 9% |
| 석재(stone-large) | 1.4% | 4%(1채) |

이전 결과(5.2의 후보 그대로)는 벽돌 68.4%, 블록 15.3%, 미장 13.1%, 타일·석재 0%였다. 22채 표본이라 한 채가 4.5%포인트이므로 계열 안의 비율은 이 정도 차이에서 멈췄다.

## 규칙에 반영한 것

- 5번 줄(단독주택)과 4번 줄(연립·다세대 10층 미만): 준공 연도 구간마다 후보 칸 수를 늘려 가중치로 썼다(예: 1982~1999년은 `[0,2,15,16,0,15,26,26,29,30]`, 벽돌 6칸·흰 타일 2칸·드라이비트 1칸·회색 미장 1칸). 흰 타일(26)은 `cheongnyangni-588-street-shops`, 주민센터 두 장의 흰·크림 타일 건물, 석재 무늬(22)는 5층 빌라 한 채, 회색 미장(30)은 `hillside-housing-b`의 회색 모르타르 주택과 용답·경희중고 사진에서 왔다.
- 7(glass-light): 2000년 이후 근생·업무 후보에 추가. `chamsari-gil-glass-commercial`, `cheongnyangni-station-curtain-wall`의 연한 유리 상가.
- 30(render-gray): 주택 4·5번 줄, 교육 8번 줄에 추가.
- 역 갈래: 역사는 `40,40,25,32,39`, 역 출입구·역무는 `26,1,32,20`, 차고는 `8,19,34`, 주차장은 `19,20,37`(주차장은 콘크리트와 루버).
- 대학(이름에 대학교·캠퍼스·대학원)은 석재 위주 `22,22,24,21,0,44,22`(8u).
- 사진을 찾지 못한 것: 28(mosaic-blue)은 1990년대 이전 근생과 2000~2012년 주택 후보에 1칸씩, 49(glass-block)는 2005년 전 숙박시설 후보 4칸 중 1칸으로만 넣었다. 두 종의 사진 근거는 없다.
