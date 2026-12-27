# 서울 명소 큰 건물 전용 모형

[정본](../../CANONICAL.md#문서-등급) · [PRD LQ-05](../../PRD.md#첫-시험-범위) · [3D 에셋 생성·적층·조립](../ASSET-BUILD-CANON.md#모델-적층-순서)

2026-12-27. [부위와 조립 순서](../../game-map/tools/factory/models/README.md)에 따라 건물 윤곽과 사진을 대조한다. x축은 정면을 보고 오른쪽, z축은 정면 바깥쪽이다. 치수는 별도 출처가 없으면 사진과 지도에서 추정한 모형 값이다.

[합격 목록](../../game-map/tools/factory/models/links/large.json)과 [검토 중인 목록](../../game-map/tools/factory/models/links/large-next.json)은 조각에 있는 번호를 한 번씩만 쓴다. 지도에는 합격한 모형을 잇는다. `model`은 모형 이름, `settings.model.json`은 파일 이름이다. 떨어져 선 건물은 따로 잇는다. 한 몸인 건물에서 함께 가릴 번호는 `hide`에 적는다. 면적 20㎡ 이상인 각 건물은 합친 윤곽이 면적의 90%를 초과해 덮어야 한다. 고척돔 내부의 `osm/way/842076947`은 [중복 목록](../../game-map/tools/factory/run/overlapped.json)에 따라 이미 가렸다. 사진 원본은 저장소에 두지 않는다.

브이월드 18단계 항공사진은 [지붕색 측정 자료](../../game-map/tools/factory/README.md)를 읽어 건물의 위쪽을 확인한다. 5m 눈금을 두고 조각의 바닥 윤곽을 겹친다. 촬영 방향에 따라 옥상 위치가 벽 아래와 어긋나므로, 위치와 방향은 지상 윤곽을 따르고 사진에서는 지붕의 비례와 배치를 잰다.

둥근 지붕은 둘레의 첫 점과 끝 점을 한 번만 쓰고 이웃 면의 법선을 이어 빛이 고르게 번지게 한다. 금속과 흰 막의 경계는 나눈다. 먼 모형에서도 층을 구분하는 유리 띠를 남긴다.

## 국회의사당

조각 `-19_3` · `11560000261600`

브이월드 윤곽 154.4 × 113.8m를 처마 끝에 맞춘다. 기록에 따라 지상 6층, 기단 5.44m, 대계단 폭 50m, 열주 높이 32.5m, 돔 밑지름 64m, 전체 높이 69.19m로 놓는다. 조각의 7층·28m와 차이가 있다. 정면과 뒤에 팔각기둥 여덟 개씩, 양옆에 네 개씩 더 놓는다. 창 여섯 줄과 청동 살창, 위아래로 꺾인 처마, 돔 둘레의 긴 창, 푸른 옥상과 양옆 설비는 사진을 따랐다. 뒤 출입문 근접 사진 없음. 위에서 보면 돔 중심은 처마 중심과 거의 겹친다. 돔 양쪽으로 짙은 설비 마당, 네 귀의 밝은 상자와 파란 덮개가 있다.

[한국민족문화대백과사전의 기단·기둥·돔 치수](https://encykorea.aks.ac.kr/Article/E0006572) · [국가기록원의 본관 배치와 기둥 수](https://theme.archives.go.kr/next/koreaOfRecord/parliamentBldg.do) · [정면 기둥·창·처마](https://www.ohmynews.com/NWS_Web/View/img_pg.aspx?CNTN_CD=IE002290600) · [정면 창틀과 청동 살창](https://upload.wikimedia.org/wikipedia/commons/0/0e/Republic_of_Korea_capitol.jpg) · [앞과 오른쪽 옥상](https://biz.chosun.com/en/en-society/2026/02/24/6U4PTMY6PJHBPDPJWIPCDUQWO4/) · [뒤와 측면](https://issuefeed.dcinside.com/content/2200599) · [계단 아래에서 본 열주와 처마](https://www.ohmynews.com/NWS_Web/View/at_pg.aspx?CNTN_CD=A0001958136)

## 63빌딩

조각 `-17_4` · `11560000073990` · `11560000073670` · `11560000071720` · `11560000071730` · `11560000071580` · `B0010000000RDNQUN` · `B0010000000RD8SYE`

지상 60층의 본관을 높이 249.6m로 잡았다. 지도에는 본관 252m, 남서쪽 낮은 건물 249.58m로 나온다. 항공사진과 지상 사진에 맞춰 본관 한 채만 높이고 별관은 길이 148m, 높이 약 20.4m로 잡았다. 반사 유리의 깊이는 위 25.9m에서 아래 39m까지 늘어난다. 강 쪽 좁은 면에는 세로 홈과 검은 띠 두 쌍, 두 긴 면에는 한화생명 표지가 보인다. 2026년 6월에 문을 연 퐁피두센터 한화는 길이 약 150m의 흰 유리로 별관을 감쌌다. 바깥 유리는 곡률 반경 0.8m, 최대 너비 1.375m다. 주차장 쪽의 세 단 유리와 도로 쪽의 낮은 출입구, 정원을 향한 큰 창을 구분했다. 두 간판에는 Centre Pompidou와 Hanwha를 두 줄로 쓴다. 남서쪽 외벽의 근접 사진 없음. 별관 북서쪽 설비 세 줄과 본관 옥상 원형 표지를 항공사진에서 확인했다. 북서쪽 원통형 시설 자리에는 정원과 둥근 채광창이 보인다. 그 시설 번호는 본관의 윤곽에 넣지 않는다. 남동쪽 정면은 세로 창살 간격이 약 1.5m이고 층마다 가로로 둘로 나뉜다. 안테나를 포함한 높이는 274m다. 남동쪽 현관 `11560000071730`은 너비 17.1m, 높이 5.2m다. 조각에서 본관 윤곽과 4.53m 떨어져 있어 현관 번호에 차양과 양옆 석재 기둥, 유리문을 따로 놓는다.

[대한민국역사박물관의 높이와 유리 설명](https://www.much.go.kr/webzine/vol24/sub2-5.html) · [서울연구원의 층수 기록](https://data.si.re.kr/photo/collection/572) · [퐁피두센터 한화의 개관 시점](https://www.centrepompidou-hanwha.kr/about-us/museum_v1) · [설계사의 유리 외벽 길이와 조명](https://www.wilmotte.com/en/projects/centre-pompidou-x-hanwha-seoul/) · [곡면유리 반지름과 폭](https://www.exteriormagazine.co.kr/ExteriorInsight/?bmode=view&idx=173713620) · [경향신문의 안테나 포함 높이](https://www.khan.co.kr/article/202010021204001/amp) · [강 쪽과 남동면, 별관](https://data.si.re.kr/photo/06t00105ba32000) · [북서면의 금빛 유리](https://data.si.re.kr/photo/06t00105ba32000) · [본관의 야간 층 띠와 옛 상가](https://www.travelbook.co.jp/topic/11452) · [강 쪽 세로 홈과 두 쌍의 띠](https://reamoments.blogspot.com/2015/03/seoul-63-square-hanwha-hotel-and.html) · [남동쪽 별관과 본관 유리 칸](https://www.wilmotte.com/en/projects/centre-pompidou-x-hanwha-seoul/) · [정원과 본관 쪽 창](https://www.wilmotte.com/en/projects/centre-pompidou-x-hanwha-seoul/) · [낮은 유리벽의 두 줄 글자](https://www.wilmotte.com/en/projects/centre-pompidou-x-hanwha-seoul/) · [개관을 앞둔 북서쪽 입구 야경](https://news.nate.com/view/20260414n12647) · [낮은 쪽 입면을 그린 조감도](https://www.metalocus.es/en/news/artistic-dialogue-centre-pompidou-hanwha-jean-michel-wilmotte)

## 고척스카이돔

조각 `-23_7` · `B0010000000SINDH3`

수치지도 윤곽은 약 152 × 210m다. 조각은 4층 62m로 적었고 서울시설공단은 경기장 바닥에서 지붕까지 67.59m로 설명한다. 지붕 높이는 공단 값을 썼다. 북쪽 계단 위에 흰 기둥과 유리문을 두고 외피에 GOCHEOK, SKY DOME, 고척스카이돔을 세 줄로 새긴다. 은색 금속 띠는 뒤에서 유리벽 위로 들리고, 정상의 밝은 막은 둘레를 따로 감싼다. 남쪽 낮은 출입구의 근접 사진 없음. 항공사진의 흰 막은 긴 축이 약 20도 기울어진 105 × 129m 타원이다. 둘레의 모서리가 있는 외벽과 다른 곡선을 쓴다. 서쪽에는 높이 약 26m에 닿는 유리 아치가 있고 북쪽 계단은 아래쪽이 더 넓다. 간판과 계단의 비율은 경인로 사진을, 서쪽 유리창 높이는 학교 위에서 본 모습을 수치지도와 맞춰 추정했다. 설계 기록의 철골 지붕 크기는 약 157 × 215m다. 서쪽 사진에서 북쪽의 지붕 둘레가 높고, 금속 지붕과 흰 막 사이에 좁은 창이 이어진다. 계단 옆 낮은 출입구와 윗길, 열주 앞 세로로 긴 유리칸 세 곳을 구분한다. 광고와 장외 조형물은 넣지 않는다. 브이월드에서 다섯 줄을 재면 흰 막의 밝은 부분이 약 7.6~7.8m마다 한 번씩 보인다. 약 129m인 긴 축을 따라 17칸으로 나누고 서쪽 상공 사진의 굴곡을 따랐다. 경인로 보도 쪽에서 본 낮은 출입구는 계단 끝에서 약 9.6m 떨어진 자리에 열린다. 자주색 문 위 띠와 어두운 문틀이 그 안에 보인다.

[서울시설공단의 규모와 지붕 구조](https://www.sisul.or.kr/open_content/skydome/introduce/intro.jsp) · [구로구의 간판과 외관](https://www.guro.go.kr/www/contents.do?key=2973) · [건축공간연구원 건축상 기록](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?mm=4&num=6896&ss=1) · [앞 계단과 간판](https://www.chosun.com/national/2021/09/06/UDQ7SSLQ4FF23PMIHIQ7NTN2XU/) · [앞 유리문과 띠](https://www.seoul.co.kr/news/society/2023/07/28/20230728500109) · [위쪽 막과 이음선](https://www.archiworldjournal.com/news/articleView.html?idxno=7083) · [뒤와 옆의 아치창](https://data.si.re.kr/photo/06G00805Db32000) · [거리에서 본 세 줄 글자](https://rurubu.jp/andmore/article/21165) · [아치 아래의 출입구](https://roadex.kr/) · [간판 옆의 다리와 출입구](https://www.yonhapnewstv.co.kr/news/MYH20260414225541KQc)

## 세빛섬

조각 `-12_5` · `B0010000000RDORUP` · `B0010000000RDOCFV` · `B0010000000RDOCEU`

가빛은 남서쪽 4층(27m), 채빛은 북동쪽 3층(21m), 솔빛은 북서쪽 2층(13m)이다. 수치지도에서 각 동의 윤곽을 가져왔다. 높이는 운영사 제원을 쓴다. 조각의 높이는 차례로 14.12m, 10.74m, 7.36m다. 가빛은 층마다 바깥으로 벌어진 짙은 청록 유리벽을 가는 은빛 띠가 감싼다. 옥상에는 둥근 벽과 사선 통로가 있다. 채빛의 은회색 껍질에는 촘촘한 가로 이음이 있다. 정면 유리 위를 굵은 흰 격자가 감싸고 지붕은 가운데가 열린 은회색 고리다. 부체 양 끝에는 잔디밭이 있다. 솔빛의 벽은 약 절반이 밝은 갈색 나무판이고 나머지는 휘어진 유리다. 지붕 가운데가 열려 있다. 유리 앞을 덮던 야간 조명판을 빼고 외피의 이음새에 자홍색 등을 넣는다. 남쪽 출입구 근접 사진 없음. 예빛 수상 무대는 세 동의 윤곽 밖에 있다.

보행교는 섬 사이 세 곳, 둔치 방향 두 곳이다. 두 조각 `-12_5`, `-11_5`에서 둔치와 섬 위의 산책로는 남고 수면을 건너는 상판은 빠져 있다. 오픈스트리트맵의 부두 윤곽과 브이월드 항공사진으로 자리를 잡는다. 채빛이 동쪽 둔치로, 가빛이 남쪽 둔치와 채빛으로, 솔빛이 가빛과 채빛으로 잇는 다리를 한 번씩 그린다. 부체의 난간은 다리가 닿는 자리에서 끊는다.

[세빛섬의 부체 면적과 높이](https://www.somesevit.co.kr/kr/company/facilities.do) · [채빛과 둔치 보행교](https://www.openstreetmap.org/way/850389024) · [솔빛과 채빛 보행교](https://www.openstreetmap.org/way/850389025) · [솔빛과 가빛 보행교](https://www.openstreetmap.org/way/850389026) · [가빛과 채빛 보행교](https://www.openstreetmap.org/way/850389027) · [가빛과 둔치 보행교](https://www.openstreetmap.org/way/850389028) · [북동쪽에서 본 세 지붕과 부체](https://data.si.re.kr/photo/06o03103ba62000) · [운영사 야경](https://www.somesevit.co.kr/kr/community/news/view.do?seq=259) · [채빛과 솔빛의 야경](https://japanese.korea.net/NewsFocus/Culture/view?articleId=190972) · [위에서 본 섬 배치](https://v.daum.net/v/ELsjjOXQXl) · [동쪽에서 본 가빛 테라스와 채빛 잔디밭](https://data.si.re.kr/photo/06O03106Ba82000) · [겨울의 솔빛 살과 채빛 입구](https://commons.wikimedia.org/wiki/File:Han_river_architecture_-_as_seen_on_TV_-_panoramio.jpg) · [가빛의 진입로와 부챗살 유리](https://commons.wikimedia.org/wiki/File:Korea_Sevit_Island_01_%2814920021004%29.jpg) · [채빛의 짧은 쪽에서 본 격자](https://commons.wikimedia.org/wiki/File:Korea_Sevit_Island_08_%2814920566623%29.jpg) · [강에서 본 세 섬](https://commons.wikimedia.org/wiki/File:Korea_Sevit_Island_15_%2815540663165%29.jpg) · [가빛의 둥근 지붕과 유리](https://webzine.i-sh.co.kr/613)

## 국립중앙박물관

조각 `-13_4` · `11170000244040`

본관의 공식 길이 404m와 높이 43.08m를 기준으로 삼았다. 조각의 지상부 윤곽은 약 406.7 × 99.4m다. 동관과 서관 사이에 앞뒤가 트인 60 × 64.5m 열린마당을 두고 그 위에 지붕을 건다. 동관의 원형 으뜸홀과 긴 천창, 세로 유리창과 동쪽 테라스를 구분한다. 극장 용은 열린마당 뒤, 도서관 쪽 계단 위에 있다. 출입구 사진 두 장에서 유리 여섯 칸의 폭을 약 14.4m, 차양의 깊이를 약 5.7m로 추정했다. 문 위에는 2025년 사진의 흰색 한글과 영문 이름을 쓴다. 서관과 명단 좌표 옆의 별도 건물을 중복 연결하지 않는다. 열린마당으로 나온 둥근 유리벽 아래로 관람객이 들어간다. 반대쪽 벽에도 유리창이 있다. 하늘이 비치는 동쪽 끝 유리벽과 네모난 큰 창을 구분한다. 북쪽 벽과 서쪽 끝 외벽의 근접 사진 없음. 서관에도 작은 원형 천창이 보인다. 동관의 금속 덮개 뒤에 짙은 판 두 줄을 둔다. 위에서 본 으뜸홀 지붕은 열린마당 지붕보다 어둡다. 서관의 넓은 지붕도 돌 외벽과 달리 회갈색이다. 거울못 쪽 서관 벽은 조금 비스듬하다. 청록색 유리 위로 한 층 물러난 창과 흰 수평 띠가 보인다. 정면에 한시적으로 건 현수막은 남기지 않는다. 으뜸홀 아래의 문과 안내판은 직선으로 놓고 그 옆 계단을 뒤쪽 통로로 잇는다.

[국립중앙박물관의 시설 개요](https://www.museum.go.kr/MUSEUM/contents/M0804040000.do) · [극장 용 위치](https://www.museum.go.kr/MUSEUM/contents/M0103030000.do) · [열린마당·으뜸홀·테라스 치수와 배치](https://www.donga.com/news/amp/all/20051021/8239945/1) · [박물관문화재단의 외부 계단 안내](https://www.nmf.or.kr/user/sub/20181019123729632100_contents.do) · [박물관의 지상 층별 배치](https://www.museum.go.kr/MUSEUM/contents/M0804030000.do) · [정면의 좌우 비례](https://www.hg-times.com/news/articleView.html?idxno=277706) · [거울못에서 본 열린마당](https://longblack.co/note/1834) · [위에서 본 천창](https://moleskinearquitectonico.blogspot.com/2009/11/museo-nacional-de-corea-seul.html) · [극장 용 차양과 글자](https://www.ikoreanspirit.com/news/articleView.html?idxno=80110) · [극장 용 유리 출입문](https://mobile.newsis.com/view/NISX20210818_0001551675) · [동관 천창과 야경](https://data.si.re.kr/photo/06U00506Dc20000) · [열린마당 서쪽 벽](https://commons.wikimedia.org/wiki/File:National_Museum_of_Korea_%284%29.jpg) · [으뜸홀 곡면과 천장](https://commons.wikimedia.org/wiki/File:National_Museum_of_Korea_exterior.jpg) · [동쪽 모서리](https://commons.wikimedia.org/wiki/File:%EA%B5%AD%EB%A6%BD%EC%A4%91%EC%95%99%EB%B0%95%EB%AC%BC%EA%B4%80_%EC%99%B8%EA%B4%80.jpg) · [천장의 밤 조명](https://kr.pinterest.com/pin/59180182591444355/) · [으뜸홀 안내와 문](https://v.daum.net/v/ZO2GDA41uL) · [1층 안내도](https://www.museum.go.kr/MUSEUM/contents/M0804030000.do) · [층별 평면도와 계단](https://www.museum.go.kr/MUSEUM/contents/M0103070000.do) · [주출입구와 둥근 유리창](https://wallpapers.com/wallpapers/national-museumof-korea-exterior-9b82egdz732ongb8.html)

## 전쟁기념관

조각 `-13_2` · `11170000198960`

등록된 네 층 44.75m 본관과 두 회랑이 한 윤곽 안에 있다. 포천석을 두른 본관은 동쪽 벽이 불룩하고 북쪽 가운데가 길다. 광장 양쪽의 회랑은 각각 약 103m다. 중앙 현관의 빛 가리개와 물러선 유리문은 남쪽 사진을 따른다. 북쪽과 서쪽 전시동 외벽, 동쪽의 북쪽 절반은 사진 없음. 동편 바깥쪽에서 본 남동쪽 곡면에는 가늘고 긴 유리 칸이 있다. 항공사진에서 회랑 양 끝과 가운데의 둥근 덮개, 본관 가운데 큰 원, 북쪽 별도 원과 양쪽 긴 지붕 띠를 구분했다. 동쪽 지붕의 사각 마당과 서쪽의 연속 지붕창, 두 회랑의 꺾인 바닥 무늬도 위에서 보인다. 정면에서 본 현관 좌우의 낮은 열주는 한쪽에 16칸이다. 현관 뒤 계단을 오르면 둥근 기둥 뒤로 아치창 두 개가 만난다. 둥근 홀의 중심은 회랑 남단에서 북쪽으로 약 146m다. 바깥 둘레의 작은 세로창과 처마 밑 어두운 띠가 보인다. 양쪽 회랑은 서로 마주 보는 열주 사이가 뚫려 있다. 남단에는 낮은 돌 받침의 굴과 철제 난간, 흰 원기둥 두 개를 둔다. 전시동 정면의 큰 창은 돌기둥이 두 칸씩 끊는다. 네 장에서 함께 잰 회랑 끝은 처마 높이 약 9.3m, 지붕 턱 약 11.7m, 물가 석축 약 2.8m다.

[건축공간연구원의 층수와 외장재](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?num=389) · [설계사 건원의 배치 설명](https://www.kunwon.com/board/perform.read.php?BBS_GUBUN=1&BBS_IDX=2&SC_LOCAL=&SC_LP=&SC_SUPPLY=&SC_YEAR=&page=27) · [광장 남쪽에서 본 본관과 회랑 끝](https://view.nate.com/travel/view/108818/) · [정면 열주와 차양, 창](https://codecorea.github.io/posts/yongsan-war-memorial-seeing-koreas-last-divided-country-150/) · [현관 안 계단과 둥근 기둥](https://english.visitkorea.or.kr/svc/contents/contentsView.do?vcontsId=111400) · [현관과 회랑 깊이](https://www.dongah.co.kr/m/work/construct.php?board_id=construct&category=%EA%B1%B4%EC%B6%95&idx=576&mode=view) · [회랑 안쪽 벽과 전시동](https://www.korea.kr/news/reporterView.do?newsId=148943893) · [해질녘 모습](https://playworld365.tistory.com/18) · [서쪽 회랑 끝의 원기둥 두 개, 난간, 물가 통로](https://commons.wikimedia.org/wiki/File:War_Memorial_of_Korea_2.jpg) · [회랑 기둥 너머로 보이는 나무](https://commons.wikimedia.org/wiki/File:The_War_Memorial_Of_Korea_240615_06.jpg) · [동쪽 회랑과 본관 구석, 짝창과 짧은 돌기둥](https://commons.wikimedia.org/wiki/File:The_War_Memorial_Of_Korea_240615_07.jpg) · [동쪽 바깥에서 본 둥근 유리벽](https://commons.wikimedia.org/wiki/File:War_Memorial_of_Korea%2C_Seoul_%283%29_%2841088758612%29.jpg) · [연못과 중앙 차양, 동쪽 회랑](https://commons.wikimedia.org/wiki/File:War_Memorial_of_Korea_1.jpg) · [양쪽 돌띠에 파인 네모와 정면 창](https://commons.wikimedia.org/wiki/File:The_War_Memorial_Of_Korea_240615_03.jpg) · [두 회랑의 지붕 높이와 양 끝](https://v.daum.net/v/HqvOqs1yZT?f=p)

## 예술의전당 오페라하우스

조각 `-10_9` · `11650000189700`

지상 5층이다. 대장 높이 46.9m를 무대탑 윗면의 기준으로 삼고 원형 홀을 둘러싼 지면의 높낮이를 반영한다. 광장 쪽 원형 건물의 중심은 모형 좌표로 약 (-12, -57)m다. 청록색 큰 처마의 가운데로 둥근 흰 띠와 원통이 솟는다. 뒤에는 너비 약 31m의 큰 직사각 탑이 있고 오른쪽에 더 작은 탑이 있다. 뒤쪽 출입구 근접 사진 없음. 서쪽 삼각 지붕에 각진 홈이 있고 동쪽 계단형 옥상에는 너비 17m의 짙은 직사각형 덮개가 있다. 두 탑은 흰색 두겁이 녹색 설비 덮개를 감싼다. 북쪽 입구는 음악광장 쪽보다 낮다. 원형 열주는 사진의 기둥 간격을 따라 7.5°마다 서고 그 안으로 유리가 물러난다. 띠창은 아래로 갈수록 앞으로 나온다. 북쪽 광장에 면한 출입구는 투명한 벽으로 한 번 더 두른다. 차양은 2026년 1월 사진처럼 글자를 두지 않는다. 낮은 광장에서 본 유리 통로 위에는 둥근 기둥과 격자 유리가 한 층 더 보인다. 처마 밑 금빛 격자는 밤에 밝아진다. 북쪽 지면과 통로 위치는 수치표고와 낮과 밤의 북문 사진에서 추정했다. 유리 통로의 너비는 약 36m이고 바깥쪽 문턱은 음악광장보다 7.9m 낮다. 야간에는 상단 창 안쪽과 기둥 아랫부분에 주황색 조명이 비친다.

[예술의전당 건물 안내](https://www.sac.or.kr/site/main/content/guide) · [서초구의 건립 순서](https://www.seocho.go.kr/site/seocho/04/10404020700002015070703.jsp) · [서울시의 오페라하우스 층수와 사진](https://mediahub.seoul.go.kr/archives/2000501) · [음악광장 너머의 낮은 유리 출입구와 열주](https://mobile.newsis.com/view/NISX20260120_0003483729) · [기둥 사이 유리와 경사진 창](https://mediahub.seoul.go.kr/archives/2000496) · [북쪽 입구의 밤 조명](https://koreaxdrama.blogspot.com/2013/12/opera-house.html) · [북동쪽에서 본 두 탑](https://data.si.re.kr/photo/06O04503Aa62000) · [두 층으로 나뉜 입구 광장](https://biz.chosun.com/site/data/html_dir/2016/11/04/2016110401529.html) · [음악당과 오페라하우스 사이](https://v.daum.net/v/iItXAEeN5Y) · [예전 차양의 글자와 야경](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?num=279&page=1&tb=E) · [세 기둥과 유리문 천장](https://mediahub.seoul.go.kr/archives/2000494) · [두 광장 사이 계단](https://www.ajunews.com/view/20140110135325327) · [북쪽 유리 통로 위의 창과 기둥](https://www.behance.net/gallery/20976601/Seoul-Art-Center) · [광장 쪽 유리의 금빛과 처마 이음새](https://love.seoul.go.kr/articles/10273) · [처마 아래 받침과 유리 살](https://www.excursionmania.com/ttd/8094/seoul-arts-center-blg-8094)

## 예술의전당 음악당

조각 `-10_9` · `11650000020700`

지상 4층이며 지붕 높이는 광장 위 30.71m다. 가로 약 118m, 깊이 약 82m이며 정면이 원호를 이룬다. 청록색 지붕 안쪽에 폭이 약 22m에서 약 68m로 넓어지는 짙은 지붕을 따로 둔다. 북쪽 도로에서 본 근접 사진 없음. 위에서 찍은 사진에 도로 쪽의 둥근 벽과 양쪽의 좁은 창이 보인다. 앞쪽의 높은 벽에서 뒤쪽으로 지붕이 낮아진다. 사진 네 장에서 잰 처마 높이는 광장 바닥에서 약 8.8m다. 부채 정면의 유리 다섯 칸 위로 세로창이 솟는다. 양쪽 벽에 원형 장식이 다섯 개씩 있다. 두 입구 사이 유리와 양쪽 차양을 구분했다. 밤에는 윗벽이 파랗고 로비는 노랗다. 기둥은 둥근 몸통 위에 나팔처럼 벌어진 머리를 얹었다. 광장 쪽은 기둥 뒤로 유리창이 보인다. 옆에는 거친 돌 띠와 그 위의 가로창이 이어진다.

[예술의전당 건물 안내](https://www.sac.or.kr/site/main/content/guide) · [서초구의 건립 순서](https://www.seocho.go.kr/site/seocho/04/10404020700002015070703.jsp) · [건축공간연구원의 음악당 설명](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?num=273&page=1) · [북쪽에서 본 부채꼴 지붕과 긴 옆벽](https://data.si.re.kr/photo/06O04503Aa62000) · [광장 쪽 윗벽과 처마](https://v.daum.net/v/iItXAEeN5Y) · [광장 끝에서 본 기둥과 아래층](https://www.newspost.kr/news/articleView.html?idxno=110792) · [옆에서 본 지붕 경사](https://commons.wikimedia.org/wiki/File:Korea-Seoul.Arts.Center-02.jpg) · [옆면의 짧은 청색 창과 돌벽](https://commons.wikimedia.org/wiki/File:Seoul_Arts_Center_10.JPG) · [음악당 정면의 큰 유리 다섯 칸과 출입문 두 곳](https://mediahub.seoul.go.kr/archives/2000501) · [밤에 켠 윗벽과 로비 조명](https://www.ensembleintercontemporain.com/fr/concert/seoul-art-center-2023-04-26-19h30-seoul-art-center/) · [두 출입구와 상부 세로창](https://mediahub.seoul.go.kr/archives/2000538) · [동쪽 모서리의 원형 장식 다섯 개, 낮은 유리 차양](https://mediahub.seoul.go.kr/archives/2000501) · [서쪽 모서리의 원형 장식과 처마](https://mediahub.seoul.go.kr/archives/2000538) · [로비와 처마 뒤의 작은 둥근 지붕](https://mediahub.seoul.go.kr/archives/2000501)

## 예술의전당 한가람미술관

조각 `-10_9` · `11650000159300`

오페라하우스 북쪽에서 광장 모서리를 감싸는 꺾인 두 동을 한 건물로 놓는다. 조각은 지상 4층 23.3m이고 운영사 전시 안내의 관람층은 1~3층이다. 바깥은 긴 벽이고 광장 쪽은 9m 단위로 꺾인다. 북쪽 근접 사진 없음. 북쪽과 동쪽 위층은 항공사진처럼 다섯 개씩 늘어선 삼각형 벽 사이에 네모난 창을 넣는다. 광장 쪽의 긴 유리벽이 한 단씩 물러나고 그 아래 출입구에서 유리 차양을 내민다. 전당의 1층 도면은 계단처럼 꺾이는 로비에 출입구 세 곳을 표시한다. 광장 쪽 차양에는 가는 철제 삼각형이 이어진다. 반투명한 쇼윈도 옆 돌벽에는 전시를 바꿔 거는 틀이 있다. 기간에 따라 달라지는 전시 그림은 넣지 않는다. 1층 도면의 주출입구는 서쪽 차양 밑, 두 출입구는 옆쪽 유리벽과 안쪽 전시동에 있다. 돌 탑 앞에는 쇼윈도 두 면에 하얀 띠 두 줄이 돈다.

[예술의전당 건물 안내](https://www.sac.or.kr/site/main/content/guide) · [서초구의 건립 순서](https://www.seocho.go.kr/site/seocho/04/10404020700002015070703.jsp) · [예술의전당의 한가람미술관 층별 안내](https://www.sac.or.kr/site/main/show/show_view?SN=72601) · [도로 쪽 두 벽의 삼각형과 돌출된 창](https://data.si.re.kr/photo/06O04503Aa62000) · [광장에서 본 돌계단 모양 벽과 입구](https://note.com/luciaaki/n/nb2729d2a2080) · [모서리 양옆의 낮은 유리 로비](https://www.theden.co.kr/news/articleView.html?idxno=3503) · [외벽의 돌 탑과 쇼윈도](https://www.sac.or.kr/site/main/content/hangaramGallery) · [입구 위 유리와 지지대](https://www.sac.or.kr/site/main/content/hangaramGallery) · [눈 오는 날의 광장과 유리 차양](https://mediahub.seoul.go.kr/archives/2000538) · [입구 왼쪽 불투명 유리와 차양 살](https://mediahub.seoul.go.kr/archives/2000496) · [전당 1층 평면의 세 출입구](https://www.sac.or.kr/site/main/content/hangaramGallery) · [위층 두 전시실](https://www.sac.or.kr/site/main/content/hangaramGallery)

## 예술의전당 서울서예박물관

조각 `-10_9` · `11650000020570`

음악당 남쪽의 긴 건물에 왼쪽 둥근 지붕과 광장 쪽 유리 입구를 놓는다. 대장 높이는 25.2m다. 둥근 지붕을 가운데 두고 양옆에 회색 평지붕이 있다. 오른쪽은 건물이 낮아지며 18m 간격으로 벽이 접힌다. 건물 중심보다 광장이 약 3m 낮고 뒤쪽은 3~7m 높다. 뒤쪽 출입구 사진 없음. 전시동의 휜 벽에는 긴 창 두 줄이 있다. 그 위 반원 아래는 안으로 들어간다. 좁은 두 벽 사이를 유리로 막고 오른쪽으로 낮은 유리 복도를 잇는다. 창 위 현관은 서예박물관과 Calligraphy Art Museum 두 이름을 쓴다. 네 사진에서 유리문은 전시동 중심 부근, 차양 앞선은 유리 복도보다 약 5.7m 앞으로 나온다. 현관 두 쌍의 문 사이에 안내판이 있다. 차양 밑 가운데의 작은 조명 줄과 옆쪽 검은 등 두 개를 구분한다.

[예술의전당 건물 안내](https://www.sac.or.kr/site/main/content/guide) · [서초구의 건립 순서](https://www.seocho.go.kr/site/seocho/04/10404020700002015070703.jsp) · [서예박물관 층별 안내](https://www.sac.or.kr/site/main/content/seoulCalligraphy) · [광장 너머 전시실 모서리](https://data.si.re.kr/photo/06O04503Aa62000) · [정면의 두 창과 문 위 두 이름](https://www.ktourmap.com/spotDetails.jsp?contentId=3058180) · [왼쪽 석벽과 오른쪽 긴 동](https://mediahub.seoul.go.kr/archives/2000538) · [현관 옆면의 한글](https://mediahub.seoul.go.kr/archives/1503414) · [낮은 동의 키 큰 유리창](https://www.newspost.kr/news/articleView.html?idxno=110792) · [유리벽의 세로 칸](https://english.visitseoul.net/attractions/Seoul%20Arts%20Center%20-%20Seoul%20Calligraphy%20Art%20Museum/ENPx6grff) · [정면 유리 출입문 두 쌍과 가운데 안내판](https://mediahub.seoul.go.kr/archives/2000501) · [곡면 유리 두 띠와 현관 잔 조명](https://mediahub.seoul.go.kr/archives/2000496)
