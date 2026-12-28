# 홍대 건물 외관

[정본](../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../PRD.md) · [그래픽 렌더링](../GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) · [지형 데이터](../TERRAIN-DATA-CANON.md#도시) · [Three.js 제작·검수](../../THREEJS-ART-PRODUCTION-CANON.md)

2026-12-13 · 홍대 구역(`hongdae`)의 장소 건물과 이름 있는 건물은 실물 외관과 대조해 부위별로 만든다. 모형은 [홍대 건물](../../game-map/src/world-real/hongdae/buildings.js)과 [외관 부재](../../game-map/src/world-real/hongdae/exterior.js)에 있다.

## 만드는 방법

- **외곽과 높이.** 벽은 GIS건물통합정보(AL_D010_11)의 외곽을 그대로 세운다. 높이는 GIS 높이, 층수는 건축물대장 표제부(OA-22424) 또는 GIS 층수다. 외곽이 없는 장소는 OpenStreetMap 건물 외곽을 쓴다.
- **부재.** 상자 하나를 세우지 않는다. 벽은 기둥·층 띠·창틀처럼 길게 이어지는 부재로 짜고, 창은 그 사이에 남는 유리면이다. 기단석·옥탑은 모서리가 닳은 돌(`chiseled`), 둥근 기둥과 곡선 차양은 단면을 끌고 간 관(`lofted`)으로 만든다. 바닥에서 5m까지는 꼭짓점 색으로 어둡게 한다(`bakeVerticalAO`와 같은 식). 한 지도 조각의 공공건물은 꼭짓점에 색·거칠기·금속성을 담은 메시 하나로 그린다(`batchStaticParts`와 같은 결과).
- **밤.** 창의 일부는 노을과 밤에 따뜻한 실내광으로 켠다. 켜지는 비율은 건물마다 표의 값이다.
- **표현값.** 사진에서 읽은 색(hex)·창 분할·간판 크기는 표현값이다. 사진이 보여 주지 않는 면은 앞면과 같은 재료로 둔다.

## 부위 표

열: 외곽·높이(자료값) / 몸체와 창 / 기단·띠·지붕 / 출입구·간판 / 근거 사진.

| 건물 | 외곽·높이 | 몸체와 창 | 기단·띠·지붕 | 출입구·간판 | 근거 사진 |
| --- | --- | --- | --- | --- | --- |
| 홍익대학교 정문(홍문관) | GIS 24814, OSM w1441620363·w1252834300~302·w168370555. 16층 64.75m | 좌우 동은 주황빛 벽(#d98e6c)에 층마다 사각창. 공중 연결부는 층마다 높이 70%의 청록 띠창(#4f857c)이 모든 면을 끊김 없이 두르고, 띠 아래 16% 높이의 살구색 석재 띠(#d7b59e). 오른쪽 탑(#d6b2a4)은 창이 거의 없는 분홍 판석 벽 | 띠창 위 깊이 0.7m 차양, 연결부 바닥 20m·지붕 45m, 탑 64.75m | 연결부 아래가 캠퍼스 진입로 | [위키미디어 공용](https://commons.wikimedia.org/wiki/File:Hongik_University_Gate.jpg) · [블로그](https://blog.naver.com/studioelvis2016/221532643948) |
| KT&G 상상마당 홍대 | GIS 28241, OSM w299797614. 7층 28.1m | 회갈색 노출 콘크리트(#999a95), 곡선 개구부 안 유리와 가로 살 | 개구부 깊이 0.52m | 아치형 유리 입구 | [중앙일보](http://jmagazine.joins.com/monthly/view/323766) · [블로그](https://blog.naver.com/hatty-/223388777828) |
| 마포평생학습관 | GIS 2402(마포도서관). 5층 26.9m | 분홍빛 회색 석재(#beaba3) 테두리, 정면은 청색 유리 격자(#3f6a82), 옆면은 기둥 0.9m의 사각창 | 기단 1.2m, 파라펫 1.1m, 옥탑 6×5×3m | 흰 차양 11×3.4m, 높이 3.6m | [블로그 1](https://blog.naver.com/bluesouled/100092879450) · [블로그 2](https://blog.naver.com/suruk/150177105439) |
| 연세대학교 김대중도서관 | GIS 20866·26963. 5층 25.15m | 가로 줄눈(1.2m)의 갈색 석판(#a78b73), 옆면은 창 없음, 정면은 청록 유리 띠(#3f8a86) | 파라펫 1m | 유리 캐노피 7×2.8m | [뉴스 1](http://news.naver.com/main/read.naver?oid=003&aid=0011175513) · [뉴스 2](http://news.naver.com/main/read.naver?oid=002&aid=0002314485) |
| 마포중앙도서관 | GIS 48003. 6층 19.8m(GIS) | 회백색 판재(#d6d5cf)에 띠창, 정면은 푸른 격자 커튼월(#4e7ea0) | 1층 5m 유리, 파라펫 1.2m | 기둥 뒤로 물러난 1층, 차양 16×4m | [뉴스](http://news.naver.com/main/read.naver?oid=011&aid=0003179183) · [건축가 블로그](https://blog.naver.com/hongsungjun-arch/221162273525) |
| 마포소금나루도서관 | OSM w1546680609. 9.9m, 3층 | 미색 판재(#d3c3a9), 폭 3.6m 간격의 검청색 창 | 1층 3.2m 유리, 파라펫 0.9m | 자주색 간판 띠(#7d2f6e) | [블로그 1](https://blog.naver.com/8ydragon8/223958766875) · [블로그 2](https://blog.naver.com/ksj2305/224319879159) |
| 마포구립서강도서관(서강동복합청사) | GIS 14061. 5층 26.4m | 베이지 석재(#c5b69f), 정면은 옅은 청록 커튼월(#8fbcc0)과 1.5m 세로 틀 | 1층 4.2m, 파라펫 1m | 하부 긴 차양 20×3m | [블로그 1](https://blog.naver.com/logbook00/223729224355) · [블로그 2](https://blog.naver.com/rmapo/220422308273) |
| 이한열기념관 | GIS 29570. 4층 11.7m | 황회색 석판(#bbae99), 폭 1m의 작은 세로창 | 1층 3.2m는 비어 있는 주차 공간 | 문틀 위 돌출 석판 명패 | [블로그](https://blog.naver.com/a1k1/222279075072) · [노컷뉴스](http://news.naver.com/main/read.naver?oid=079&aid=0000040971) |
| 최규하 가옥 | GIS 28839. 2층 7m | 적벽돌(#975d49), 세로로 나눈 사각창 | 밝은 석재 기단 1m, 녹색 우진각 지붕(#5f8f6a) 높이 2.2m, 흰 처마 | 마당에서 돌계단으로 오르는 현관 | [나무위키](https://namu.wiki/w/%EC%84%9C%EC%9A%B8%20%EC%84%9C%EA%B5%90%EB%8F%99%20%EC%B5%9C%EA%B7%9C%ED%95%98%20%EA%B0%80%EC%98%A5) · [블로그](https://blog.naver.com/luchadora_/223818932394) |
| 탈영역우정국 | GIS 13913. 2층 7.83m | 황갈색 타일(#a86f4f), 상층 짙은 녹색 띠창(#2e4a3f) | 파라펫 0.7m | 검은 틀의 유리문 | [한국관광공사](https://www.koreatriptips.com/tourist-attractions/3082465.html) |
| 극장PLOT | GIS 42765(5층 15m) 지하 극장 | 위층은 회색 콘크리트(표현값) | 1층 3.6m | 깊이 1.8m의 푸른 간판 상자(#334969), 지하 계단과 푸른 난간 | [네이버 지도](https://map.naver.com/v5/entry/place/1417622775) |
| 마포아트센터 | GIS 32161. 5층 27.2m | 은회색 패널(#cdd0d1)에 띠창, 광장 쪽 푸른 격자 커튼월(#3e6578) | 1층 5.4m, 파라펫 1.4m | 광장 위 곡선 차양(폭 26m, 높이 9m, 기둥 4개) | [건축도시공간연구소](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?mm=4&num=211&ss=1) · [블로그](https://blog.naver.com/smjxx2000/221446718499) |
| 신촌문화발전소 | GIS 121620. 4층 15.81m | 미색 벽(#e4dcd1), 정면 모서리 통유리 | 층마다 주황 띠(#be7d39) 0.7m | 유리문 옆 이름 글자 | [블로그 1](https://blog.naver.com/damienyeon/224319735764) · [블로그 2](https://blog.naver.com/inplan_blog/222832395622) |
| 신한카드 SOL페이 스퀘어 | GIS 1993(1층 5.2m), 메세나폴리스몰 안 | 갈색 금속 루버(#675440) 0.6m 간격 | — | 검은 간판 띠(#151617) | [블로그](https://blog.naver.com/pinks2sob/223354936504) |
| 연희예술극장 | GIS 109441. 8층 29.5m, 지하 극장 | 회색 석재(#c3bcb0), 1층 청록 유리(#2c5856) | 녹슨 갈색 띠(#784d38) | 검은 돌출 간판 상자(B1), 지하 계단 마당 | [서울문화재단 1](https://blog.naver.com/i_sfac/222184262923) · [서울문화재단 2](https://blog.naver.com/i_sfac/221717652569) |
| 콘서트홀 나누 | GIS 2817. 4층 13.35m, 지하 공연장 | 연회색 석재(#c3bcae), 한 줄 다섯 칸 사각창 | 1층 유리 점포 3.4m | 공용문 안 계단 | [블로그](https://blog.naver.com/lulunanna-/224267250174) |
| 포스트극장 | GIS 29574(드림빌딩). 7층 27.06m | 적벽돌(#914e3f) | 파라펫 0.9m | 지름 2.2m 둥근 벽돌 기둥, 검은 세로 간판 | [블로그 1](https://blog.naver.com/quark84/224370215774) · [블로그 2](https://blog.naver.com/adailystory/224376515206) |
| 홍대 롤링홀 | GIS 24554. 6층 23.2m | 연회색 판재(#bfbeb9) | — | 붉은 입구 벽(#a4302a)과 검은 상자 차양 | [블로그 1](https://blog.naver.com/checkilout/221514244980) · [블로그 2](https://blog.naver.com/qhrtmd2/223323176865) |
| AK플라자 홍대(애경타워) | GIS LC TOWER#(67601, 13층 65.5m)·LC TOWER(67600, 32.6m) | 0~6m 어두운 유리 기단, 6~30m 흰 패널 저층부(#e3e4e1, 1.4m 줄눈), 30m 위 유리 탑(#5a7a8d, 세로 살 1.6m) | 길 쪽 끝면에 폭 16m·깊이 1.8m의 굵은 흰 틀(틀 두께 1.2m)로 두른 큰 유리창(9~28m), 그 아래 6m에서 9m로 기울어진 면 | 옆 동(32.6m)은 창 없는 흰 벽 | [다음 뉴스 1](https://v.daum.net/v/20221228101906195) · [다음 뉴스 2](https://v.daum.net/v/20180828134543181) |
| 롯데호텔 L7 홍대 | GIS 49026. 20층 80m | 흑회색 패널(#46494d)과 은회색 세로 부재(#b0b3b3), 회청색 반사유리 커튼월 | 1층 6m, 금색 입구 틀 | 옥상 노란 L7 띠 | [블로그 1](https://blog.naver.com/smhl2_/222636063344) · [블로그 2](https://blog.naver.com/h_m1221/222594658811) |
| 라이즈호텔 | GIS 54414. 20층 79.6m | 짙은 회색 석재(#414247)에 격자 펀치창 | 1층 7m 쇼윈도 | 흰 RYSE | [블로그](https://blog.naver.com/meinrochen/222138901215) · [슬리스트](http://www.slist.kr/news/articleView.html?idxno=317232) |
| 머큐어 앰배서더 홍대 | GIS 61767. 18층 74m | 회백색 패널(#d6d3cc), 정면 회청색 세로창 | 1층 6m, 검은 문틀 | 측벽 세로 호텔명 | [다음 뉴스](https://v.daum.net/v/20200729095854854) · [JLL](https://www.jll.com/ko-kr/newsroom/jll-korea-completed-sale-advisory-of-hongdae-mercure-hotel) |
| 서교타워 | GIS 22399. 19층 72.7m | 분홍빛 회갈색 석재(#b49891)에 녹회색 펀치창 | 1층 5m | 상단 모서리 흰 글자 | [네이버 부동산](https://land.naver.com/info/complexGallery.nhn?rletNo=12396&imageId=12396@20110421194348755677) |
| LG팰리스빌딩 | GIS 29148. 18층 71.94m | 회백색 띠(#d8d7ce)와 진한 청록 띠창(#2f5f63) | 1층 5m 상가 | 상가 간판 | [블로그 1](https://blog.naver.com/lrealty/221570246623) · [블로그 2](https://blog.naver.com/takecjh/223669474069) |
| 파라다이스텔 | GIS 2768. 19층 70.35m | 녹청색 커튼월(#3f6e62)과 은회색 틀(#939d9b) | 회백색 하부 패널 | 상가 간판 | [호갱노노](https://hogangnono.com/apt/byu54) |
| 마젤란21 오피스텔 | GIS 3034. 18층 65.5m | 청색 반사 커튼월(#3e6a8c) | 베이지 석재 기단(#cbbca4), 높이 8m 원기둥 네 개 | 띠 중앙 금색 글자 | [호갱노노](https://hogangnono.com/apt/byt6c/0/1) · [네이버 부동산](https://land.naver.com/info/complexGallery.nhn?rletNo=12391&imageId=12391@20110421193116689158) |
| 미래프라자 | GIS 30667. 15층 65.21m | 짙은 코발트 커튼월(#1f3a6a), 연회색 측벽 | 1층 5m | 둥근 모서리 곡면 전광판(표현하지 않음) | [블로그 1](https://blog.naver.com/3222973/223432073071) · [블로그 2](https://blog.naver.com/aboutfan/223588918865) |
| 토로스 쇼핑타워 | GIS 2734. 11층 57.5m | 창이 드문 보랏빛 가로 패널(#878291), 1.6m마다 밝은 줄(#dadae1) | 1층 9m 쇼윈도 | 상단 영화관 간판 | [블로그 1](https://blog.naver.com/goldk0807/223167598910) · [블로그 2](https://blog.naver.com/emflazocu73/223046875765) |
| 홍익대 제2기숙사 | GIS 39387. 24층 74.5m | 밝은 회색 패널(#d3d1c9)의 작은 펀치창 | 짙은 회색 테두리(#62676b) | — | [건축가 블로그](https://blog.naver.com/hongsungjun-arch/221742804872) · [다음 뉴스](https://v.daum.net/v/20160215053005578) |
| 메세나폴리스 | GIS 23960. 32층 164m | 회색 고층 외벽(#8d949a)과 반사 유리 세로 띠(#4a6b7c) | 파라펫 2m | — | [블로그 1](https://blog.naver.com/babyq_/224020866677) · [블로그 2](https://blog.naver.com/abluesky89/224396015976) |
| 마포 한강 2차 푸르지오 | GIS 39682. 36층 118.22m | 회백색(#dfdfd8) 벽의 작은 연속창 | 짙은 녹회색 옥탑 테두리(#365354) 3m | 상단 PRUGIO | [블로그](https://blog.naver.com/pjssam/222792417838) · [호갱노노](https://hogangnono.com/apt/aBR20) |
| DMC 래미안 e편한세상 | GIS 11410-34021. 35층 104.05m | 아이보리(#e2dad0) 벽의 세대 창 격자 | 갈색 옥탑(#826d60) 2.5m | — | [뉴스](http://news.naver.com/main/read.naver?oid=009&aid=0004074627) · [블로그](https://blog.naver.com/cbja1109/222254947955) |
| 세브란스병원 본관 | GIS 11410-46715. 21층 104m | 백색 패널(#e3e5e5)과 청회색 띠창(#5d7380) | 1층 8m, 파라펫 1.6m | 상단 병원명 | [블로그](https://blog.naver.com/knsafe/221200764615) · [이투데이](http://www.etoday.co.kr/news/section/newsview.php?idxno=1591068) |

## 거리 지물

| 지물 | 위치(자료값) | 모양(표현값) | 근거 사진 |
| --- | --- | --- | --- |
| 홍대입구역 9번·1번 출구 | OSM 노드 [3404932011](https://www.openstreetmap.org/node/3404932011)(9번), [3404932012](https://www.openstreetmap.org/node/3404932012)(1번) | 서울 지도의 지하철 출입구 모형(돌 난간·유리·평지붕)이 OSM 출입구 점에 이미 선다. 새 모형을 겹쳐 세우지 않고 근접 18구도로 확인한다 | [위키미디어 공용](https://commons.wikimedia.org/wiki/File:Hongik-university-station-entrance-9-20181121-083316.jpg) |
| 걷고싶은거리 버스킹존 2~4 | 어울마당로 111·127·143 앞 카카오맵 구역 핀([버스커메이트](https://buskermate.com/busking/hongdae.html))이 건물 안에 찍혀 있어, 어울마당로 중심선에서 핀 쪽으로 5.5m 옮긴 자리에 둔다. 1존 핀은 홍익로 쪽 중심선에 더 가까워 넣지 않았다. 긴 변은 그 자리의 길 방향(31°·53°·82°) | 지름 6m의 짙은 회색 원형 바닥(#62616a), 원을 감싸며 한쪽으로 풀리는 석재 3단(#cbc8c2, 단 높이 0.18~0.58m), 굽은 파란 가로등 두 개(#2f7fc1) | [마포구 관광](http://blog.naver.com/mapotour7878/223605250168) · [뉴데일리](https://www.newdaily.co.kr/site/data/html/2022/03/31/2022033100259.html) |
| 경의선숲길 표지 | 3번 출구 북쪽 공원 경계와 진입로가 만나는 곳(37.55865, 126.92542, 추정)을 가장 가까운 보행로 중심선(37.5586386, 126.9253987)으로 옮겼다. 긴 변은 보행로 방향 146° | 길이 8m·높이 0.95m의 내후성 강판(#6e3a24), 금색 이름 글자 자리, 흰 자갈 바닥 | [블로그 1](https://blog.naver.com/rosehjo/220408118306) · [블로그 2](https://blog.naver.com/onesun012/223223722421) |

## 근접 검수

건물마다 여섯 구도(정면 근접, 정면 중거리, 왼쪽·오른쪽 모서리, 높은 사선, 출입구)를 한낮·노을·밤에 찍고, 한낮은 후처리를 끈 화면도 찍는다. 같은 화각의 실물 사진 대조 시트는 사진 옆에 근접과 중거리를 세 빛으로 둔다. WebGL 오류나 페이지 오류가 나면 실패다. 결과와 시트 경로는 [검사 기록](../../evidence/verification.md)에 적는다.
