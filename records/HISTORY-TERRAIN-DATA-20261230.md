# 지형 데이터 경과 기록

[기록](../CANONICAL.md#문서-등급) · 2026-12-30 · [LocationQuest PRD LQ-05](../PRD.md#첫-시험-범위) · 정본: [지형 데이터와 렌더러 인계](../design/TERRAIN-DATA-CANON.md)

2026-12-30 문서 정리에서 [지형 데이터와 렌더러 인계](../design/TERRAIN-DATA-CANON.md)의 광주시 공간정보 해시 목록·미사용 자료 목록·고가 하천 고도 보정 표·서울 명소별 세부 대조 및 제외 후보 표를 원문 그대로 옮겼다. 현행 원천 우선순위와 인계 규칙은 정본에 있다.

## 광주시 공간정보 파일 (2026-12-05 검증)

파일 이름의 날짜가 판본이다. 2026-12-05에 [내려받기 도구](../game-map/tools/geography/get_public_data.py)로 다시 받은 23개와 교량·하천구역·자전거도로·가로수 4개의 SHA-256이 보관본과 같았다.

| 번호 | 자료 | 판본 | SHA-256 | 수집 목록에서 |
| --- | --- | --- | --- | --- |
| [15120692](https://www.data.go.kr/data/15120692/fileData.do) | 등고선 | 20251120 | `0a509d0a5465` | contours |
| [15120688](https://www.data.go.kr/data/15120688/fileData.do) | 도로면 | 20251120 | `68ed2c9713bb` | street_objects. 코스 작성·코스 지도도 읽는다 |
| [15120865](https://www.data.go.kr/data/15120865/fileData.do) | 하천 | 20251125 | `aad0206350e3` | streams |
| [15120746](https://www.data.go.kr/data/15120746/fileData.do) | 횡단보도 | 20251125 | `ac077caddfa8` | street_objects. 코스 지도도 읽는다 |
| [15120737](https://www.data.go.kr/data/15120737/fileData.do) | 과속방지턱 | 20251120 | `385c0141d07d` | street_objects |
| [15120728](https://www.data.go.kr/data/15120728/fileData.do) | 주차장 | 20251124 | `06cb10c09b1d` | street_objects |
| [15101144](https://www.data.go.kr/data/15101144/fileData.do) | 가로등 | 20251120 | `7367a4c43348` | street_objects |
| [15120724](https://www.data.go.kr/data/15120724/fileData.do) | 정류장 | 20251124 | `37f3fa54c0b8` | street_objects. 코스 작성도 읽는다 |
| [15036910](https://www.data.go.kr/data/15036910/fileData.do) | 차량방호안전시설 | 20251126 | `a036f21638d5` | street_objects |
| [15120742](https://www.data.go.kr/data/15120742/fileData.do) | 보안등 | 20251124 | `6c412b9e0fd7` | street_objects |
| [15036928](https://www.data.go.kr/data/15036928/fileData.do) | 옹벽 | 20251126 | `ecb18951abd7` | street_objects |
| [15120686](https://www.data.go.kr/data/15120686/fileData.do) | 담장 | 20251120 | `1e5e971ed5f1` | street_objects |
| [15120858](https://www.data.go.kr/data/15120858/fileData.do) | 호안 | 20251125 | `f1ab21cdcd14` | street_objects |
| [15120863](https://www.data.go.kr/data/15120863/fileData.do) | 저수호안 | 20251124 | `3b75068e3444` | street_objects |
| [15101132](https://www.data.go.kr/data/15101132/fileData.do) | 포장 | 20251125 | `dfde80048bc3` | street_objects |
| [15120850](https://www.data.go.kr/data/15120850/fileData.do) | 보 | 20251124 | `873ba5f48c17` | street_objects |
| [15120729](https://www.data.go.kr/data/15120729/fileData.do) | 중앙분리대 | 20251124 | `dc9213c4a561` | street_objects |
| [15120739](https://www.data.go.kr/data/15120739/fileData.do) | 교통표지판 | 20251120 | `e8862b0ce31d` | street_objects |
| [15120690](https://www.data.go.kr/data/15120690/fileData.do) | 도로표지판 | 20251120 | `15f44fd18006` | street_objects |
| [15120708](https://www.data.go.kr/data/15120708/fileData.do) | 소방시설 | 20251124 | `c1651f4b176f` | street_objects |
| [15121143](https://www.data.go.kr/data/15121143/fileData.do) | 배전함 | 20251125 | `fad44317d807` | street_objects |
| [15120820](https://www.data.go.kr/data/15120820/fileData.do) | 점용시설(점) | 20251124 | `606d2f4f30cf` | street_objects |
| [15091505](https://www.data.go.kr/data/15091505/fileData.do) | 신호등 | 20260529 | `1be6661cb9c7` | street_objects |

## 받았지만 코드가 읽지 않는 자료 목록

- `public-data/gwangju-buildings-all.json.gz`(`4facc6827a9c`, 199,682채, 경도 127.120~127.480): 저장소의 어느 코드도 읽지 않는다.
- `public-data/city/`의 지류 15042224, 도로중심선 15042237, CCTV 15101143, 석축 15120707, 육교 15120721, 미끄럼방지시설 15120741, 기타시설점 15120815, 배수문 15120853, 낙차공 15120855, 고수호안 15120856, 공원 15120882, 기타시설면 15121071, 제방 15121079, 하천예정지 15121085, 소교량 15121089. 공원 15120882는 장소 이야기의 출처 링크로만 쓴다.
- 팀 보관 폴더 `graphics-sources/raw/admin/15120731.bin`(경기도 광주시_행정구역경계 [15120731](https://www.data.go.kr/data/15120731/fileData.do), 2025-11-24 등록, `3116690e0e0c`): `BML_ADMB_AS` 10개 면에 오포읍·광남동이 한 덩이로 남은 이전 구획이다. 상가정보(2026-09-30)와 행정동 경계 파일은 16개 행정동을 쓴다. 읽지 않고 대조에만 썼다. 바뀌지 않은 6개 읍면과의 면적 겹침(IoU)은 0.957~0.984, 오포1·2동·신현동·능평동의 합과 오포읍은 0.975, 광주시 바깥 경계는 0.989였다.
- `public-data/`의 기호건물 15120682, 건축물주제도 층수별 15122657, 건축물주제도 15122764, 건축물 층별개요 15123233과 3D-GloBFP 비교 자료(`glob3d.json`). 3D-GloBFP는 층수를 구분하지 못해 쓰지 않았다. [기록](../evidence/verification.md#건축물대장과-상가정보로-만든-건물-749채--2026-12-04)
- 저장소의 `gyeongan-overture-2026-11-18.geojson.gz`와 `gyeongan-street-202605.geojson.gz`는 이전 판이다. 어느 수집 목록도 가리키지 않는다.
- `public-data/city/buildings.json.gz`, `public-data/city/shops.json`, `public-data/world2/dem.tif`는 임시 작업 폴더를 가리키는 링크다. 그 폴더가 지워지면 끊긴다. 같은 내용이 `gwangju-buildings.json.gz`, `shops-city.json`, `copernicus.tif`에 있다.

## 고가도로에 덮인 하천 수면 보정 표 (2026-12-25)

| 조각 | 하천 | 전(m) | 후(m) |
| --- | --- | --- | --- |
| `-17_-3` | 홍제천 | 35.67 | 19.76 |
| `-17_-2` | 홍제천 | 32.24 | 24.80 |
| `-18_-3` | 홍제천 | 31.90 | 19.07 |
| `-18_-2` | 홍제천 | 29.05 | 16.53 |
| `-19_-2` | 홍제천 | 25.52 | 12.66 |
| `-19_-1` | 홍제천 | 25.22 | 12.09 |
| `-20_-1` | 홍제천 | 22.74 | 6.91 |
| `-8_-2` | 청계천 | 17.83 | 10.51 |

## 서울 명소별 모델 세부 대조·제외 후보 표

  | 잠실 지물 | 자료값과 표현값 |
  | --- | --- |
  | 롯데월드 실내 어드벤처·판매시설 | w26281660 안의 A/D 50.25m와 판매시설 2동 각 34m를 GIS 외곽과 대장 높이로 그린다. 어드벤처의 유리 지붕 단차는 표현값이다. |
  | 잠실체육관·한성백제박물관 | GIS 11710-17514·11710-25024 외곽을 쓴다. 체육관의 대장 높이 41m는 같은 터의 두 체육관이 함께 쓰는 값이어서 사진에서 잰 27m로 그린다. 박물관은 대장 높이 15.2m를 쓴다. |
  | 서울아산병원 | GIS의 동관 80.2m·서관 57.4m·신관 72.08m·별관동 19.18m를 각각 그린다. |
  | 매직캐슬과 놀이기구 | 성은 w714737958에 둔다. 자이로드롭은 롯데 자료의 70m를 쓰고 자이로스핀은 기록점 n13686835405에 둔다. 나머지 크기는 표현값이다. [롯데 자료](https://www.lotte.co.kr/upload/post/magazine/190212105847790.pdf#page=20) |
  | 서울올림픽기념관·석촌호수 아뜰리에·소마미술관 | 기념관은 파크텔 옆 저층 GIS 외곽 11710-23175에 세운다. 아뜰리에는 GIS 11710-18258과 대장 높이 8.27m를 쓴다. 소마미술관은 r6185424에 둔다. [서울올림픽기념관 사진](https://www.much.go.kr/cooperation/net/oly.do) |
- **경기장 다섯 곳.** 서울월드컵경기장, 목동종합운동장 주경기장, 목동야구장, 효창운동장, 잠실야구장은 [경기장 목록](../game-map/geodata/cities/seoul/landmarks/stadiums.json)의 자리에 관중석이 있는 모형으로 세운다. 관중석의 안팎은 건물 기록의 외곽과 구멍을 따른다. 관중석은 깊은 쪽일수록 높다. 같은 경기장을 나눠 적은 기록은 모형이 대신한다. 잠실야구장은 지도 기록에 없어 수치지도 외곽(B0010000000RQOKTU)으로 [새 건물 목록](../game-map/tools/factory/run/new-buildings.json)에 넣는다. [경기장 모형](../game-map/src/world-real/stadiums.js)

  | 경기장 | 자료값 | 표현값 |
  | --- | --- | --- |
  | 서울월드컵경기장 | 최고 높이 49.4m, 지상 6층([서울시설공단](https://sisul.or.kr/open_content/worldcup/introduce/history.jsp)). 막 지붕([국가기록원](https://theme.archives.go.kr/next/worldCup2009/openStadium.do)) | 기단 9m, 두 단 관중석, 지붕 안쪽 테의 높이, 돛대 16개 |
  | 목동종합운동장 주경기장 | 3층, 본부석 지붕의 외곽(GIS 11470-30470) | 바깥벽 6.5~14.9m, 본부석 지붕 19m, 조명탑 4개 |
  | 목동야구장 | 3층, 관중석 지붕의 외곽(GIS 11470-117770) | 바깥벽 3.9~16.2m, 관중석 지붕 18m, 조명탑 4개 |
  | 효창운동장 | 외곽(OSM r4147859) | 바깥벽 8.9~9.6m, 본부석 지붕 11m, 조명탑 4개 |
  | 잠실야구장 | 외곽, 3층 | 바깥벽 6.7~27.6m, 띠 지붕, 조명탑 6개 |

  월드컵경기장을 뺀 네 곳은 높이를 적은 자료가 없다. 높이, 좌석 색, 조명탑의 자리와 높이(39m)는 사진을 보고 정한 표현값이다.
- **종로·광화문.** 이름 있는 건물 24동(OSM 외곽과 대장·OSM 높이)과 광화문 월대·해치·12·23분수·세종대왕상 앞 과학기구·거북선은 [종로·광화문 랜드마크](../design/JONGNO-LANDMARKS-CANON.md)가 부위·치수·색과 자료값·표현값을 정한다. 외곽 안의 옛 GIS 필지 조각(D타워 자리 37개 등)은 모형이 대신한다.

  홍대 구역은 홍익대학교 정문 홍문관, KT&G 상상마당 홍대, 마포평생학습관, 레드로드 광장 피크닉 탁자, 경의선숲길의 선형 벤치 7곳과 자전거 거치대 1곳을 목록에 둔다. 2026-12-11 OpenStreetMap 추출본과 남산·강남·동대문·홍대 장소 목록으로 다시 만든 서울 목록은 405행이다. 기존 생성 규칙으로 고른 공원 시설 351곳을 포함한다. 건물은 GIS건물통합정보(AL_D010_11)와 서울시 건축물대장 표제부(OA-22424)를 대조한다. [홍대 모형](../game-map/src/world-real/hongdae-landmarks.js) 2026-12-13부터 홍대 건물 26곳과 거리 지물의 자리·외관은 [홍대 건물 외관](../design/landmarks/HONGDAE-CANON.md)의 부위 표를 따르고, 구역 행은 `geodata/cities/seoul/landmarks/hongdae.json`에 있다.

  | 홍대 지물 | 자료값과 표현값 |
  | --- | --- |
  | 홍익대학교 정문(홍문관) | GIS 24814와 [OSM 건물 w1441620363](https://www.openstreetmap.org/way/1441620363). 표제부 상수동 72-1의 16층·64.75m를 쓴다. [연결부 w1252834302](https://www.openstreetmap.org/way/1252834302)의 바닥 20m·지붕 45m, 좌우 동 w1252834300·w1252834301, 타워 w168370555를 따라 통로를 연다. 밝은 석재와 녹청색 띠창은 사진에서 읽었다. [홍익대 사진](https://photo.hongik.ac.kr/photo/index.do?articleNo=281&mode=view) |
  | KT&G 상상마당 홍대 | GIS 28241, [OSM w299797614](https://www.openstreetmap.org/way/299797614), 표제부 서교동 367-5의 7층·28.1m를 쓴다. 어울마당로와 잔다리로에 면한 벽에 회색 노출 콘크리트, 깊이 0.52m의 곡선 개구부, 유리와 가로 살을 그린다. [외관 사진](https://weekly.cnbnews.com/news/article_print.html?no=143600) |
  | 마포평생학습관 | 홍대 장소 목록의 구역 상자 안 랜드마크 한 곳이다. GIS 2402, [OSM w298530917](https://www.openstreetmap.org/way/298530917), 표제부 서교동 341-1의 5층·26.9m를 쓴다. 회색 석재 외벽과 출입구 유리 면을 그린다. [서울시 외관 사진](https://mediahub.seoul.go.kr/archives/2012241) |
  | 어울마당로·홍대입구역 앞 광장 | 보행 광장 면은 [OSM w1275790934](https://www.openstreetmap.org/way/1275790934)·w1275296586·w1275296596, 벤치는 n6411666356을 기존 지물 층에서 읽는다. 7번 출구 쪽 피크닉 탁자는 [OSM n6411666804](https://www.openstreetmap.org/node/6411666804)에 놓는다. 탁자 너비 1.68m·상판 높이 0.73m는 표현값이며 긴 쪽을 광장 가장자리와 나란히 둔다. |
  | 경의선숲길 연남동 구간 | [OSM w477482749](https://www.openstreetmap.org/way/477482749)의 `leisure=park` 면을 기존 녹지 층에서 읽는다. `-18_0`, `-18_-1`, `-19_-1`에서 녹지 면으로 잘린다. 선형 벤치는 OSM w605263231·w605263234·w605263257~w605263260·w605545319, 거치대는 w605545321을 쓴다. 벤치 깊이 0.48m와 좌판 중심 높이 0.42m, 거치대 높이 0.71m는 표현값이다. [서울시 공원 안내](https://parks.seoul.go.kr/park/detailView.do?pIdx=1383) |
  | 광장무대·여행무대·출구 앞 조형물 | 구의회 지도에서 무대 구역을 확인했다. OpenStreetMap 추출본에는 두 무대와 출구 앞 조형물의 위치를 특정할 점이나 외곽이 없다. [마포구의회 위치도](https://council.mapo.seoul.kr/attach/record/MAPO/appendix/a09/A0008548.pdf#page=5) · [마포구 여행무대 사진](https://www.fnnews.com/news/202404251444208097) |
  | 경의선숲길 옛 철길 | 서울시 사진에서 남은 선로를 확인했다. 연남동 공원 면과 교차하는 OpenStreetMap 철도선은 지하 현행 노선이다. 지상에 남은 레일의 선형은 추출본에 없다. [서울시 현장 사진](https://mediahub.seoul.go.kr/archives/2017162) |

  강남의 대표 건물 네 곳, 도산공원 입상과 묘소도 같은 목록에 둔다. 공원 시설은 남산과 강남 장소 목록을 읽고 기존 212곳에 66곳을 더한다. 건물은 GIS 외곽을 따라 벽을 세우고 지붕의 최고점을 건축물 높이에 맞춘다. 외벽·유리·지붕은 조각마다 한 메시로 그린다. [강남 모형](../game-map/src/world-real/gangnam-landmarks.js)

  | 지물 | 위치·외곽·방향 근거 | 높이와 표현값 |
  | --- | --- | --- |
  | 도산안창호기념관 | [OSM 기념관 점 368635852](https://www.openstreetmap.org/node/368635852), [건물 외곽 608019614](https://www.openstreetmap.org/way/608019614), GIS건물통합정보 11680000053690. 서울시 보행자 출입구 OA-21699 B0348_001 쪽으로 정면을 둔다. | 높이 7.35m. 금속 외벽 패널과 스테인리스 지붕을 그린다. 지붕 앞뒤 높이 차 1.35m와 유리 입구 폭은 표현값이다. [강남구의회 현황 사진](https://www.gncouncil.go.kr/attach/council_text/319/319_2_5.pdf#page=12) · [설계자 도면과 마감표](https://masilwide.smilecast.co.kr/Image/backissues/V34-359.compressed.pdf#page=45) |
  | 도산 안창호 선생상 | [OSM 입상 점 5761152203](https://www.openstreetmap.org/node/5761152203). [중앙 원형 광장으로 들어가는 길 608019617](https://www.openstreetmap.org/way/608019617) 쪽을 향한다. | 2003년 재건립 기록의 본상 너비 1.3m·높이 4m, 좌대 너비 2.2m·높이 1.8m를 쓴다. 좌대 깊이 1.85m와 뒷짐을 진 자세, 엉덩이까지 오는 양복 상의는 서울시 사진을 바탕으로 잡은 표현값이다. 둘레는 사진대로 반지름 10m의 돌 포장 원형 광장과 그 가장자리 경계석, 앞쪽의 길이 7.6m 낮은 단을 깐다. 광장 가장자리(반지름 8.7m)에는 앞 단 쪽을 비우고 벤치 다섯 개와 화단 다섯 개를 번갈아 둔다. 좌대는 낮은 받침 위의 밝은 화강암 한 덩어리(`#c9c4b9`)로, 재건립 기록의 2.2×1.8m 대신 서울시 사진에서 잰 비례(폭 = 상 높이의 0.75, 높이 = 0.4)에 따라 폭 3.0m·깊이 2.5m·높이 1.6m로 그린다(조정자 판정 2026-12-13), 본상의 어깨 폭은 사진에서 잰 좌대 폭의 0.52배(약 1.15m), 상의 여밈·깃·단추를 얕게 새긴다. 청동색은 `#9d9883`, 금속성 .18이다(한낮 역광에서도 정면이 읽히게). 광장 반지름과 단의 길이는 사진을 바탕으로 잡은 표현값이다. 몸은 돌린 단면(외투·머리)과 굽은 관(다리·팔)으로 짓는다. [입상·묘소 모형](../game-map/src/world-real/gangnam/dosan.js) [서울시 입상 사진](https://mediahub.seoul.go.kr/uploads/mediahub/2024/01/hhJmIVIBUhjCvitlrCcxFEflaDJbIJbz.png) · [재건립 규격](https://www.seoul.co.kr/news/2003/05/13/20030513020008) |
  | 안창호와 이혜련 묘소 | [OSM 기념비 점 5761152204](https://www.openstreetmap.org/node/5761152204)(묘소 앞 비석)에 세우고 [진입로 608019615](https://www.openstreetmap.org/way/608019615)를 바라보게 둔다. 국토지리정보원 수치지도는 읽지 않는다. | 봉분 약 5×3.45m, 봉분 높이 1.52m, 상석 너비 2.4m, 묘비 높이 1.57m는 사진 비례로 정한 표현값이다. [서울시 봉분 사진](https://mediahub.seoul.go.kr/uploads/mediahub/2024/01/BgSDrQvFVUqmhUaDucAUglnTEvhZMDQN.png) |
  | 국립중앙도서관 본관 | [OSM 본관 점 5735953082](https://www.openstreetmap.org/node/5735953082), [여러 동이 이어진 외곽 256787242](https://www.openstreetmap.org/way/256787242). 점을 포함하는 GIS 11650000135360 외곽에 본관을 세우고, 전면은 OA-21699 B0506_001이 있는 반포대로 쪽이다. | GIS 11650000143390의 본관 지상 7층을 층수 환산 규칙으로 23m에 놓고, 낮은 연결부에는 GIS 11650000135360의 12.6m를 쓴다. 사진대로 전면은 1.6m 깊이의 돌기둥(약 6.8m 간격)과 그 사이 유리벽, 층마다 가는 금속 가로대를 두고, 높이 80%부터 꼭대기까지 몸체보다 4.5% 넓게 내민 다락층에 가는 띠창 한 줄을 둔다. 기둥 깊이·간격과 다락층의 내밂은 사진을 바탕으로 잡은 표현값이다. [도서관 본관 전경](https://nl.go.kr/resource/templete/nl/img/sub/1f01.jpg) · [본관 시설 현황](https://www.nl.go.kr/NL/contents/N50106012000.do) |
  | 서초문화예술회관 | [OSM 외곽 175353456](https://www.openstreetmap.org/way/175353456), GIS 11650000068870. 정면은 강남대로의 북동쪽 광장을 향한다. | 4층·22.8m 외곽에 평지붕을 얹는다. 높이 5.15m의 ㄱ자 전광판과 폭 3.1m의 유리 승강기를 표현한다. [서초구 2025년 외관 사진](https://mbook.newstool.co.kr/daumeditor/images/2025/04/30/10/59/08_img1.jpg) · [서초구 개보수 기록](https://seocho.newstool.co.kr/view.php?aid=15951&eid=8939) |
  | 한전아트센터·전기박물관 | [OSM 공연장 점 13805209954](https://www.openstreetmap.org/node/13805209954), [박물관 점 368734562](https://www.openstreetmap.org/node/368734562), [복합 건물 외곽 379417019](https://www.openstreetmap.org/way/379417019). GIS 11650000024840·061840·198990·221910 외곽을 쓰고 OA-21699 B0514의 북쪽 입구 쪽으로 유리 전면을 둔다. | 대장은 미술관 외곽 셋(11650000061840·198990·221910)에 17층·92.43m, 전력문화회관 외곽(11650000024840)에 17층·55m를 준다. 사진에서 한전아트센터 간판을 단 탑은 앞의 곡면 유리 홀 높이의 약 다섯 배라 92.43m 탑과 16.6m 홀에 맞으므로, 탑은 미술관 외곽 서쪽 위 38×28m 들인 동(92.43m), 미술관 외곽은 16.6m 홀, 55m 외곽은 층마다 띠창을 낸 사무동으로 그린다. 홀의 북서쪽 정면은 최대 6m(정면 길이의 8%) 바깥으로 휜 유리와 2.2m 간격 가로대, 탑은 3m 간격 세로 지느러미와 꼭대기의 빛나는 간판 띠다. 휨 깊이·지느러미 간격·간판 띠 높이 3.2m는 표현값이다. [한국전력 외관 사진](https://www.kepco.co.kr/assets/images/pages/media/artcenter_img_02.webp) · [GS건설 전경](https://gsenc.com/FileUpload/Bbs_New/2025%20GS%EA%B1%B4%EC%84%A4%EB%B8%8C%EB%A1%9C%EC%96%B4_2.pdf#page=47) |
  | 강남대로 미디어폴 | 강남구 자료는 강남역에서 신논현역까지 760m 구간에 18기를 기록한다. OpenStreetMap 서울 추출본과 서울시 시설물·지주 자료에서 미디어폴 개별 위치를 찾지 못했다. | 서울시의회 자료의 규격은 1.6×1.5×10.9m다. 지도에 추가한 기둥은 0기다. [강남구 보도자료와 사진](https://www.gangnam.go.kr/board/B_000031/1072536/view.do?mid=ID01_0313&pgno=281) · [서울시의회 운영 현황](https://ms.smc.seoul.kr/attach/record/SEOUL/appendix/a11/A0067596.pdf#page=9) |

  동대문 장소 목록(`dongdaemun-places.geojson`)의 랜드마크 72곳 중 외관을 식별할 수 있는 건물 10곳을 골랐다. 목록 밖의 평화시장·동대문종합시장·광장시장과 체험관이 속한 서울풍물시장을 별도로 추가한다. 위치는 서울 OpenStreetMap 2026-12-11 추출본과 GIS건물통합정보(AL_D010_11)를 대조했다. 동대문종합시장과 평화시장은 동·서 지도 조각이 각각 자기 건물을 그린다. 공공건물 모형은 GIS 외곽과 높이를 가져온다. 시장의 정면 방향·색·간판 띠와 아케이드 입구 치수는 사진에서 정한 표현값이다. [서울 공공건물 모형](../game-map/src/world-real/gangnam-landmarks.js)

  | 새 지물 | OpenStreetMap과 GIS건물통합정보 번호 | 높이와 표현값 |
  | --- | --- | --- |
  | 평화시장 | 동·서동 [OSM 628936822](https://www.openstreetmap.org/way/628936822)·[759409643](https://www.openstreetmap.org/way/759409643), GIS 11140000139290·11140000061990 | GIS 높이 누락. OSM 3층을 9.9m로 환산했다. 청계천 쪽에 수평 띠창과 청회색 간판 띠를 둔다. [서울연구원 외관 사진](https://data.si.re.kr/photo/05x10205cd7000) · [서울미래유산](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=458) |
  | 동대문종합시장 | 시장 [OSM 358098018](https://www.openstreetmap.org/way/358098018), GIS 11110000090280·11110000053990·11110000061690. 서쪽 D동 조각은 GIS 외곽 안 좌표를 쓴다. | GIS 본동 27.7m, D동 저층 외곽 10.2m. 하천 쪽 창과 간판 띠를 그린다. [서울미래유산 A·B·C동 사진](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=479) · [D동 사진](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=483) |
  | 광장시장 | 시장 [OSM 607083156](https://www.openstreetmap.org/way/607083156), 창경궁로 입구 [OSM 8299072710](https://www.openstreetmap.org/node/8299072710), GIS 11110000209130 | GIS 2층 환산 높이 7m. 황갈색 벽과 창경궁로 쪽 아치를 그린다. 아치는 벽면에 표시하며 최대 폭 8m, 전체 높이 4.35m다. [서쪽 정문 사진](https://commons.wikimedia.org/wiki/File:Gwangjangmarket_mainentrance.jpg) · [서울역사아카이브 지붕 아케이드](https://museum.seoul.go.kr/archive/archiveNew/NR_archiveList.do?ctgryId=CTGRY617&subCtgryId=CTGRY620&type=A) |
  | 서울풍물시장 | 시장 [OSM 416556412](https://www.openstreetmap.org/way/416556412), GIS 11230000367180 | GIS 외곽은 옛 숭인중학교 이름으로 남아 있다. 서울시가 기록한 시장 2층에 맞춰 높이 6.8m를 쓴다. 시장 입구 쪽에 색을 나눈 간판 띠를 둔다. [동대문구 입구 사진](https://memory.ddm.go.kr/items/show/61) · [서울시 시설 자료](https://www.kbiz.or.kr/download.do?fleDwnDs=bbsAttachFile&orgalFle=eab3b5eab3a0ebacb828ed928debacbcec8b9cec9ea5292e706466&saveFle=177061200133892223.pdf&seq=89964#page=2) |
  | 드라마센터 | 공연장 [OSM 13805210307](https://www.openstreetmap.org/node/13805210307), GIS 11140000156470. 출입구 점과 극장 본체가 지도 조각 경계 양쪽에 있어 극장 외곽 안 좌표를 쓴다. | GIS 16m. 갈색 벽과 낮은 띠창을 그린다. [서울문화재단 외관 사진](https://magazine.sfac.or.kr/html/content_view.asp?CateMasterCd=200&CateSubCd=2102&PubDate=201909) |
  | 삼일로창고극장 | 극장 [OSM 13805210289](https://www.openstreetmap.org/node/13805210289), GIS 11140000002110·11140000055190 | GIS 8.17m·7.13m. 창고와 연결 건물의 붉은 벽과 어두운 지붕을 그린다. [서울기록원 외관 사진](https://archives.seoul.go.kr/upload/contents/2023/1218/104438988.pdf#page=12) |
  | 소월아트홀 | 공연장 [OSM 468973437](https://www.openstreetmap.org/way/468973437), GIS 11200000260800 | GIS 29.94m. 따뜻한 색 벽과 유리 전면을 그린다. [리모델링 전경](https://m.go.seoul.co.kr/news/localnews/local_seoul/2022/03/18/20220318012005?cp=seoul) |
  | 전태일기념관 | 기념관 [OSM 355937418](https://www.openstreetmap.org/way/355937418), GIS 11110000184030 | GIS 23.5m. 붉은 벽과 저층 유리 입구를 그린다. [서울시 기념관 사진](https://mediahub.seoul.go.kr/archives/2018589) |
  | 충무아트센터 | 공연장 [OSM 400847810](https://www.openstreetmap.org/way/400847810), GIS 11140000189640 | GIS 43.15m. 길에서 보이는 넓은 유리 정면을 그린다. [중구문화재단 전경](https://www.caci.or.kr/Down/Board/202501/%5B%EB%B3%B4%EB%8F%84%EC%9E%90%EB%A3%8C%5D%EC%B6%A9%EB%AC%B4%EC%95%84%ED%8A%B8%EC%84%BC%ED%84%B0_%EA%B0%9C%EA%B4%80_20%EC%A3%BC%EB%85%84%2C_%EC%83%88%EB%A1%9C%EC%9A%B4_%EB%8F%84%EC%95%BD_%EC%9C%84%ED%95%9C_%EB%9D%BC%EC%9D%B8%EC%97%85_%EA%B3%B5%EA%B0%9C.pdf#page=1) |
  | 청계천박물관 | 박물관 [OSM 487580779](https://www.openstreetmap.org/way/487580779), GIS 11200000301970 | GIS 20.2m. 청계천 쪽 긴 유리 전면을 띠 모양으로 그린다. [서울역사박물관 건물 소개](https://museum.seoul.go.kr/www/intro/annexIntro/annex_19/annex_19_02.jsp?sso=ok) · [서울시 사진](https://mediahub.seoul.go.kr/archives/1504481) |
  | 아라리오뮤지엄 인 스페이스 | 미술관 [OSM 4243951690](https://www.openstreetmap.org/node/4243951690), GIS 11110000155580 | 옛 공간사옥 GIS 15.4m. 검은 벽돌의 어두운 외벽을 그린다. [한국문화원 사진](https://www.korean-culture.org/koreanet/view.do?seq=2977) |
  | 아르코예술극장 | 극장 [OSM 416291717](https://www.openstreetmap.org/way/416291717), GIS 11110000103110 | GIS 28.5m. 붉은 벽돌 벽과 저층 창을 그린다. [서울미래유산 외관 사진](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=297) |
  | 아르코미술관 | 미술관 [OSM 750371348](https://www.openstreetmap.org/way/750371348), GIS 11110000028520 | GIS 12m. 마로니에공원 쪽 붉은 벽돌 벽을 그린다. [한국문화예술위원회 외관 사진](https://arko.or.kr/artcenter/content/516) |
  | 대학로예술극장 | 극장 [OSM 357951927](https://www.openstreetmap.org/way/357951927), GIS 11110000099600 | GIS 31.93m. 어두운 벽과 저층 유리 면을 그린다. [한국문화예술위원회 외관 사진](https://www.arko.or.kr/theater/content/623) |

  | 이번에 외관 모형을 추가하지 않은 후보 | 이유 |
  | --- | --- |
  | 서울풍물시장 전통문화체험관 | 체험 시설은 시장 안에 있다. 서울풍물시장 건물 외관을 표시한다. |
  | 남산골한옥마을·운현궁·창덕궁 낙선재·북촌한옥청·창경궁·이화장 | 한옥 마을·궁·고택의 전각은 기존 지도 건물 자료로 그린다. |
  | 서울남산국악당·서울돈화문국악당 | 한옥 지붕과 낮은 벽이 외관의 특징이다. 평지붕 공공건물 모형을 적용하면 그 형태가 사라진다. |
  | 한양도성박물관·서울약령시한의약박물관·선농단역사문화관 | 서울디자인지원센터·서울한방진흥센터 내부 또는 선농단 아래 전시 공간이다. [한양도성박물관](https://museum.seoul.go.kr/www/intro/annexIntro/annex_11.jsp?sso=ok) · [한의약박물관](https://museum.ddm.go.kr/guide/guide2.php) · [선농단역사문화관](https://www.ddm.go.kr/sun/contents.do?key=1508) |
  | 떡박물관·종이나라박물관·두산아트센터 연강홀·우리소리도서관·탑골미술관(서울노인복지센터)·한국의집 민속극장·대학로극장 쿼드·홍익대 대학로 아트센터·푸르지오 아트홀·성동청소년문화의집·쇳대박물관 | 복합·공용 건물 안 시설이다. 쇳대박물관과 NC문화재단은 같은 건물로 매칭된다. |
  | 씨어터쿰·열린극장·올웨이즈씨어터·마루아트홀·북촌창우극장·스카이씨어터·대학로자유극장·단막극장·공간아울·해바라기 소극장·링크아트센터·링크아트센터드림·성균소극장·예스24아트원·예그린씨어터·엠스테이지·미마지아트센터 물빛극장·아르코꿈밭극장·드림시어터 소극장·NOL 유니플렉스·대학로티오엠·예스24스테이지 | 극장·공연장 호별 입구 또는 상가 외벽 간판이 식별점이다. |
  | 예화랑·선화랑·뮤지엄멋 (museum mut)·써드베란다·뮤지엄헤드 | 골목 전시공간과 갤러리다. 지도에서 주변 건물과 구분되는 외관 모형은 추가하지 않는다. |
  | 성동구립도서관·명보아트홀·동국대학교 박물관·NC문화재단 | 외벽에서 확인할 수 있는 기존 건물이다. 이번에는 시장과 사진으로 외관의 특징을 확인한 문화 건물을 우선했다. |
  | LG상남도서관 | 별도 도서관 건물이다. 후보 점과 GIS 외곽을 확인했고 외관 사진은 연결하지 못했다. |
  | 서울특별시교육청 동대문도서관 | 후보 좌표가 우산각공원 공중화장실 외곽에 걸린다. |
  | 국립극장 | 국립극장 후보 외곽은 단지 경계다. 현재 타일의 큰 GIS 외곽은 별관동으로 기록돼 해오름극장 높이와 외곽을 연결하지 못했다. [국립극장 배치](https://www.ntok.go.kr/ntok-en/cm/cntnts/cntntsView.do?cntntsId=2655&mi=21359) |
  | 동대문운동장기념관·동대문역사관 | 공원에 노출된 외관이 있다. 지도에는 OpenStreetMap 건물 외곽이 있고 GIS 대장 높이가 없어 기존 지도를 쓴다. [서울시 외관 사진](https://mediahub.seoul.go.kr/archives/2011680) |
  | 창신소담도서관·성동구립매봉산숲속도서관 | 창신소담도서관은 후보 점과 GIS 외곽이 어긋나고 매봉산숲속도서관은 현재 타일에 OpenStreetMap 외곽만 있다. |
  | 남산서울타워 | 기존 N서울타워 모형이 그 위치에 선다. |

  후보 72곳에 동상·비석 항목은 없다. 후보 밖의 버들다리 전태일동상은 [OSM 4800325462](https://www.openstreetmap.org/node/4800325462)에 기록된 반신상이다. 기존 동상 모형은 큰 좌상과 입상을 그려 이번 목록에는 이 반신상을 넣지 않는다. [서울시 동상 사진](https://mediahub.seoul.go.kr/archives/2018589)

  | 입구 | 위치와 방향 | 모형 |
  | --- | --- | --- |
  | 남대문시장 1번 출입구 | 37.559946, 126.976045. [중구 감성가로 사업](https://www.junggu.seoul.kr/news/content.do?cid=1429589621&cmsid=16207&mode=view)과 [시장 안내](https://namdaemunmarket.net/board/b03/10934)가 가리키는 숭례문 맞은편 진입로다. [OSM 남대문시장길 78503333](https://www.openstreetmap.org/way/78503333)과 [시장 외곽 78503350](https://www.openstreetmap.org/way/78503350)의 교차점에 길을 가로질러 놓는다. | 기존 출입구 사진을 기준으로 기둥 두 개와 상부 간판, ‘남대문시장’과 ‘1 GATE’ 글씨를 그린다. 너비 8m와 높이 5.2m는 표현값이다. 중구는 2026년 7월 게이트 정비를 발표했다. 1번의 정비 후 간판과 기둥 배치는 확인하지 못했다. [중구 제공 정비 사진](https://img4.yna.co.kr/etc/inner/KR/2026/07/07/AKR20260707023100004_05_i_P4.jpg) [1번 출입구 사진](https://jprime.ismcdn.jp/mwimgs/f/7/620mw/img_f79beceaf1efbbfe5d226611e0b5781b1946684.png) · [서울미래유산 사진 목록](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?fetchStart=1&htNo=471&searchTitle=%EB%82%A8%EB%8C%80%EB%AC%B8&srchType=title) |
  | 인사동 남쪽 남인사마당 | 37.571347, 126.987464. 인사동길 6의 ‘박자혜 산파 터’ 표석 좌표를 쓴다. 표석은 [OSM 인사동길 26658460](https://www.openstreetmap.org/way/26658460) 남단의 보행로 쪽을 향한다. [종로구시설관리공단](https://www.ijongno.co.kr/www/124) · [역사지리정보 표석 기록](https://www.hisgeo.info/wiki/index.php?title=표석_박자혜&oldid=6917) | 무릎 높이의 돌 표석과 새긴 제목. 너비 0.55m, 높이 0.6m, 깊이 0.4m는 표현값이다. [민족문제연구소 설치 사진](https://www.minjok.or.kr/archives/118106) · [2026년 현장 사진](https://www.mt.co.kr/amp/society/2026/08/15/2026081412563811872) |
  | 인사동 북쪽 북인사마당 | 37.575279, 126.983164. [OSM ‘일획을 긋다’ 외곽 1118577997](https://www.openstreetmap.org/way/1118577997)의 기록 점을 평균한다. 인사동길 26658460의 안국역 쪽 끝을 바라보는 구도를 쓴다. | 검은 붓대와 휜 붓끝, 바닥의 검은 원형 획. 높이와 획 지름은 서울시 자료대로 각각 7m, 붓대 지름 0.36m는 표현값이다. [서울시 조형물 자료와 사진](https://mediahub.seoul.go.kr/archives/169610) · [서울신문 사진](https://img.seoul.co.kr/img/upload/2008/01/09/SSI_20080109022946.jpg) |

  서울시 보행자 출입구 자료(OA-21699)와 장소 캐시에는 세 시설의 이름으로 등록된 출입구 좌표가 없다. 시장 외곽의 OSM 점에도 출입구 태그가 없다. 8번 출입구 이름이 붙은 OSM 점은 버스 정류장이다. 시장문은 위치와 사진을 연결한 1번 한 곳을 추가한다.
