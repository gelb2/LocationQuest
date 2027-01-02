# 서울 명소 큰 건물 전용 모형

[정본](../../CANONICAL.md#문서-등급) · [PRD LQ-05](../../PRD.md#첫-시험-범위) · [3D 에셋 생성·적층·조립](../ASSET-BUILD-CANON.md#모델-적층-순서)

2026-12-27. [부위와 조립 순서](../../game-map/tools/factory/models/README.md)에 따라 건물 윤곽과 사진을 대조한다. x축은 정면을 보고 오른쪽, z축은 정면 바깥쪽이다. 치수는 별도 출처가 없으면 사진과 지도에서 추정한 모형 값이다.

[지도 연결 목록](../../game-map/tools/factory/models/links/large.json)과 [대기 목록](../../game-map/tools/factory/models/links/large-next.json)은 조각에 있는 번호를 한 번씩만 쓴다. 2027-01-02 할 일 목록의 발행 지시에 따라 38개를 모두 지도에 이었다. `model`은 모형 이름, `settings.model.json`은 파일 이름이다. 떨어져 선 건물은 따로 잇는다. 한 몸인 건물에서 함께 가릴 번호는 `hide`에 적는다. 면적 20㎡ 이상인 각 건물은 합친 윤곽이 면적의 90%를 초과해 덮어야 한다. 고척돔 내부의 `osm/way/842076947`은 [중복 목록](../../game-map/tools/factory/run/overlapped.json)에 따라 이미 가렸다. 사진 원본은 저장소에 두지 않는다.

아래 한가람디자인미술관부터 꿈마루까지의 25개는 사진 대조와 감독 판정이 남은 채 지도에 이었다. 조립용 이름은 유지한다.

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

## 예술의전당 한가람디자인미술관

조각 `-10_9` · `11650000033180`

광장 쪽 유리 로비가 9m씩 두 번 앞으로 나온다. 오른쪽 돌 탑, 남쪽 자료원의 톱니 모양 유리벽, 도로 쪽 박공 네 칸을 사진에서 구별했다. 지도에는 높이 12m로 추정했다. 사진의 층 높이와 모서리 비율로 입구를 11.1m, 가장 높은 돌 탑을 15.5m로 잡았다. 도로 쪽 근접 사진 없음. 현관 오른쪽의 석재 두 면에 전시 포스터를 거는 네모 틀이 있고 위쪽은 비어 있다. 전시물을 바꿔 끼우는 틀만 만든다. 남쪽의 유리 면 아홉 칸은 각각 약 6.3m 간격이다. 광장 쪽 창은 처마 바로 밑까지 올라가고 왼쪽 긴 벽에는 작은 상부 창이 한 줄 이어진다. 유리 아래는 흰 기둥과 낮은 안내 표지를 구별한다.

[예술의전당 건물 안내](https://www.sac.or.kr/site/main/content/guide) · [서초구의 건립 순서](https://www.seocho.go.kr/site/seocho/04/10404020700002015070703.jsp) · [전당의 층별 안내](https://www.sac.or.kr/site/main/content/hangaramDesign) · [미술관과 자료원 외관](https://mediahub.seoul.go.kr/archives/2000496) · [도로 쪽 박공 네 칸](https://data.si.re.kr/photo/06O04503Aa62000) · [유리 현관과 앞뒤 돌 탑](https://mediahub.seoul.go.kr/archives/2000501) · [자료원 톱니 모양 유리벽](https://mediahub.seoul.go.kr/archives/2000496) · [현관 옆 석재와 유리의 단차](https://mediahub.seoul.go.kr/archives/2000494) · [광장에서 본 입구 왼쪽 유리](https://commons.wikimedia.org/wiki/File:Seoul_Arts_Center_04.JPG) · [전시실 셋과 출입구 배치](https://www.sac.or.kr/site/main/content/hangaramDesign)

## 국립한글박물관

조각 `-13_4` · `11170000255020`

세션 판단으로 공사 전 외관을 기준으로 삼았다. 화재 복구와 증축 뒤의 모습은 확인할 수 없다. 조각의 지상 3층, 높이 18.94m와 약 64 × 51m인 지상층 윤곽을 쓴다. 처마 안쪽에서 땅·사람·하늘을 나타내는 세 부분을 나눈다. 공사 중 항공사진의 임시 덮개는 그리지 않는다. 휴관 전 사진 두 장의 모서리, 계단, 기둥을 같은 위치에 놓고 36곳을 비교했다. 서북쪽 돌출부를 포함한 위층은 약 69 × 51m다. 전시층 아래가 모서리에서 약 13.3m로 높아진다. 2층 입구는 계단에서 약 4.7m 위다. 남쪽에는 동쪽으로 좁아지는 긴 창과 정부 상징, 두 줄의 흰 이름이 있다. 그 아래는 한글을 새긴 격자벽이다. 옥상 정원에는 굽은 길과 유리 난간, 채광창이 있다. 동쪽 외벽과 남쪽 수목에 가린 지상층 출입구는 사진 없음. 중정과 남쪽 난간 사이에는 밝은 바닥과 나무 데크가 있다. 국립한글박물관이 내려다보이는 사진에서 보이는 긴 화단을 그 둘레에 놓는다. 서북쪽 입구에는 세 쌍의 유리문이 있다. 덮개를 받치는 흰 기둥, 두 사선 기둥 아래의 갈색 돌과 계단 앞쪽의 짙은 줄은 근접 사진을 따른다.

[박물관의 건물 안내](https://www.hangeul.go.kr/info/building.do) · [휴관 전 외벽과 계단](https://www.hangeul.go.kr/webzine/202409/sub1_1.html) · [복구와 증축 계획](https://www.yna.co.kr/view/AKR20261009032200005) · [층별 안내와 중정 위치](https://www.hangeul.go.kr/renewal2023/pages/information/floor/floorGuide.jsp) · [서쪽 긴 창과 외부 계단](https://note.com/lovely_macaw93/n/nbf7646f5689d) · [서북쪽 입구와 왼쪽 유리 통로](https://www.hangeul.go.kr/webzine/201908/sub3_1.html) · [비스듬한 기둥 두 개와 처마 밑](https://commons.wikimedia.org/wiki/File:%EA%B5%AD%EB%A6%BD%ED%95%9C%EA%B8%80%EB%B0%95%EB%AC%BC%EA%B4%80%EA%B1%B4%EB%AC%BC_%282%29.jpg) · [낮은 창과 계단 옆면](https://us.trip.com/moments/detail/seoul-234-124791256/) · [1층 출입구와 중정](https://www.hangeul.go.kr/renewal2023/pages/information/floor/floorGuide.jsp) · [2층 출입구](https://www.hangeul.go.kr/renewal2023/pages/information/floor/floorGuide.jsp) · [3층 바깥 모서리](https://www.hangeul.go.kr/renewal2023/pages/information/floor/floorGuide.jsp) · [박물관이 공개한 남쪽 항공사진. 사선 창, 흰 간판과 옥상 정원](https://www.hangeul.go.kr/)

## 국립서울현충원 현충문

조각 `-14_6` · `11590000110800`

지도 조각 높이는 13m다. 콘크리트로 세운 문 위에 겹처마와 팔작지붕을 올렸다. 정면 폭은 26.4m이며 두 옆으로 더 낮은 지붕이 이어진다. 참배로는 36.74° 쪽으로 열려 있다. 지붕 안쪽 사진 없음. 세 사진에서 양끝 처마 높이는 9.5m, 가운데는 7.9m로 추정했다. 짙은 기와 밑에 흰 서까래와 공포가 달려 있다. 현충문 한글 현판 양쪽의 둥근 기둥은 네 줄로 놓인다. 양옆에는 창이 세 칸씩 있다. 뒤쪽 창 사진 없음. 양옆 흰 돌 호랑이는 앞발을 벌리고 어깨를 높이 들었다. 머리는 참배로 쪽으로 돌리고 턱을 벌린다. 좌우 세 화분은 국립서울현충원 사진에서 꽃이 핀 때를 택했다.

[국립서울현충원의 재료와 배치 설명](https://www.mpva.go.kr/snmb/www/contents.do?key=2169) · [참배로의 한글 현판과 창 세 칸씩](https://mediahub.seoul.go.kr/archives/2014612) · [현충원이 공개한 추녀와 양옆 청기와](https://www.mpva.go.kr/snmb/www/contents.do?key=2169) · [네 기둥과 계단, 양쪽 추녀의 잡상](https://www.hmap.co.kr/post/view.php?no=3558) · [옆에서 본 합각과 귀솟음](https://www.mpva.go.kr/snmb/www/contents.do?key=2169) · [현판과 흰색 공포](https://news.sbs.co.kr/news/endPage.do?news_id=N1007674423) · [오른쪽 석호의 어깨, 발, 입과 귀](https://blog.naver.com/snmblove/222457622724) · [흰 호랑이와 양쪽 세 화분](https://korelimited.com/blogs/korelimited/bringing-our-heroes-the-return-of-korea-s-independence-fighters) · [화분과 받침 위치를 앞쪽에서 본 모습](https://www.yna.co.kr/view/AKR20190508025800371)

## 국립서울현충원 현충탑

조각 `-14_6` · `11590000255480`

지도 조각의 추정 높이 5.2m는 낮은 건물 부분에 썼다. 현충원이 밝힌 탑 높이는 31m다. 항공사진에서 너비 약 54m인 양쪽 날개와 둥근 뒤쪽 덮개를 확인했다. 꺾인 날개 사이의 둥근 자리 가운데에 십자 평면의 탑을 세운다. 뒷벽 사진 없음. 참배로의 정면 사진에서 탑몸은 아래 폭 6.36m에서 위 폭 4.24m로 줄어든다. 밑의 받침은 약 13m로 벌어진다. 하단 원형 덮개를 받치는 기둥 안에 검은 제단과 향로를 둔다. 조화의 수와 위치가 시기에 따라 달라져 모형에서는 뺐다. 참배로 사진에서 제단 뒤 검은 돌의 윗면은 아래로 굽는다. 부조는 사진에서 보이는 큰 굴곡만 잡는다. 제단 위 글자 판독 불가. 향로의 둥근 몸통에는 금빛 뚜껑과 옆 고리, 아래 받침을 따로 놓는다. 제단 쪽에서 참배로로 향해 찍은 근접 사진에서 향로 양옆의 고리 위치를 잡았다. 계단 양 끝에는 낮은 돌 화단과 둥글게 다듬은 관목이 있다.

[현충원이 밝힌 높이와 제단 재료](https://www.mpva.go.kr/snmb/www/contents.do?key=2169) · [국가보훈부 설명의 십자형](https://mpva.go.kr/mpva/selectBbsNttView.do?bbsNo=211&integrDeptCode=&key=1064&nttNo=53325&pageIndex=1&searchCnd=all&searchCtgry=&searchKrwd=) · [서울사랑의 정면, 중앙 석판 높이](https://love.seoul.go.kr/articles/6643) · [제단과 계단, 좌우 날개](https://korea.kr/news/reporterView.do?newsId=148889229) · [원형 덮개와 십자 단면 끝](https://www.mpva.go.kr/snmb/www/contents.do?key=2169) · [참배로 옆에서 본 오른쪽 벽](https://www.mpva.go.kr/snmb/www/contents.do?key=2169) · [원형 덮개 측면의 경사](https://mediahub.seoul.go.kr/archives/2002013) · [둥근 향로 윗면, 고리와 물결무늬](https://www.mohw.go.kr/gallery.es?act=view&bid=0003&list_no=371451&mid=a10606030000&tag=) · [녹청색 몸통과 아래쪽 발 모양](https://plusg.kr/92351/) · [양쪽 날개와 계단 정면](https://mediahub.seoul.go.kr/archives/2001804)

## 대법원청사

조각 `-11_7` · `11650000131690` · `4042541`

중앙 고층 건물과 양옆 낮은 건물이 H자로 이어진다. 중앙은 대법원과 조각이 모두 지상 16층으로 적었고 대장의 높이는 81m다. 건축공간연구원은 19층으로 적고 외벽 재료를 포천석과 미리 만든 콘크리트판으로 밝힌다. 앞쪽 현관 지붕이 별도 번호로 겹친다. 옆 건물 끝은 안팎으로 꺾이고 지붕에는 둥근 길과 안마당이 있다. 정면 세 장을 맞추면 19m 부근의 낮은 동 위에 너비 약 66m의 본관이 물러나서 선다. 아래 일곱 줄은 유리창 열여섯 칸이 앞으로 나오고 그 위 세 줄은 스물두 칸이 이어진다. 맨 위 두 블록에는 여덟 칸씩 있다. 현관 벽에는 자유·평등·정의가 적혀 있다. 정원 청동상 크기는 법원의 작품 설명을 따른다. 북쪽 법정동 입구 사진 없음. 동쪽에서 본 서울연구원 사진에 동관의 낮은 바깥층과 높은 창 세 줄, 본관 옆의 다섯 칸씩 난 창과 꼭대기의 긴 창 세 칸이 보인다. 동관 가운데 유리 위로 낮은 네모뿔 모양 지붕창이 있고, 양쪽 세 줄은 한 줄에 스무 칸씩이다. 땅 아래 드러난 두 줄은 일곱 칸씩 넓게 열린다.

[대법원의 배치와 층수](https://museum.scourt.go.kr/supreme/building/overview/index.html) · [건축공간연구원의 외부 마감 기록](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?num=282&page=1&tb=A) · [대법원청사에 새긴 세 낱말](https://www.scourt.go.kr/portal/gongbo/PeoplePopupView.work?gubun=24&seqNum=3086) · [대법원 청사갤러리의 정원 조형물](https://www.scourt.go.kr/supreme/media/MediaActivityListAction.work?gubun=703&pageIndex=6&pageSize=4&seqnum=11) · [상공에서 본 세 동, 남쪽 담장과 옥상 정원](https://en.wikipedia.org/wiki/Seocho_District) · [정원에서 본 창과 양쪽 끝](https://www.etoday.co.kr/news/view/2250895) · [정문에서 보이는 중앙 계단과 지붕](https://www.ajunews.com/view/20230930231414137) · [현관 위 짧은 창과 현관 양옆의 큰 창](https://www.sisajournal.com/news/articleView.html?idxno=302960) · [현관의 한글과 정원 조형물](https://v.daum.net/v/20260518142315963) · [동쪽에서 본 본관 옆창과 동관 바깥 벽](https://data.si.re.kr/photo/03O01209Dc1000) · [동관 출입구와 지붕창](https://www.chosun.com/national/court_law/2023/05/02/YV5GKNR4ZVAYFP7WHWBMP6ZMKM/)

## 서울지방검찰청사 본관

조각 `-10_7` · `11650000087280` · `11650000346930`

지상 15층, 높이 72.35m다. 약 110m 길이의 높은 부분이 앞에 서고 뒤에 두 부분이 튀어나온다. 동쪽 끄트머리에 낮은 정원이 있다. 공원 위에 겹친 2012년 신관 번호는 본관 윤곽에 더하지 않는다. 공소청으로 바뀌기 전 명단의 건물 이름을 쓴다. 남쪽 창은 한 줄에 좁은 창 58개와 양 끝의 큰 창 두 개다. 열두 줄 위에 긴 창 열다섯 쌍이 있다. 양 옆은 작은 가로창과 깊게 파인 양쪽 창으로 갈린다. 누에다리 쪽에서 본 북쪽 가운데에는 꼭대기의 긴 창 네 쌍과 아래의 작은 창 세 줄, 오른쪽 한 줄 일부가 보인다. 나머지 북쪽은 사진 없음. 두 조각을 잇는 유리 통로는 본관에 한 번 둔다.

[서울중앙지방공소청 연혁](https://www.spo.go.kr/site/seoul/05/10502000000002018102506.jsp) · [신관을 지은 위치와 규모](https://www.news1.kr/society/court-prosecution/684745) · [남서쪽에서 내려본 옥상과 광장](https://www.donga.com/news/Society/article/all/20201116/103985542/1) · [남쪽 창과 동쪽 벽](https://www.ajunews.com/view/20241213212845012) · [서쪽 측창과 신관 위치](https://v.daum.net/v/20260129174433742) · [남서 모서리의 돌줄눈과 아래층 기둥](https://www.donga.com/news/Society/article/all/20241202/130549635/1) · [남쪽 창틀과 안내판](https://www.newstomato.com/ReadNews.aspx?no=1007066) · [남쪽 아래에서 본 좁은 창과 가운데 계단](https://news.nate.com/view/20231211n10385) · [석재 위의 반사와 창틀](https://www.khan.co.kr/article/202210051556001) · [동남쪽 아래층 돌 기둥과 통유리](https://www.asiae.co.kr/en/article/2023021620384683305) · [서쪽 창 세 칸](https://appleinsider.com/articles/18/01/20/south-korean-prosecutors-probe-apple-over-iphone-slowdowns) · [누에다리에서 본 북쪽 일부](https://www.fnnews.com/news/202510260700533792) · [본관과 신관 사이 통로](https://thetracker.co.kr/View.aspx?No=3920978)

## 대검찰청사 본관

조각 `-11_7` · `11650000074680`

지도에서 긴 면은 80m, 짧은 면은 24m다. 시공사 기록과 조각을 따라 지상 15층, 높이 71.35m로 잡았다. 긴 옥상에 왼쪽의 짙은 세 칸과 중앙 돌출부, 그 옆에 작은 설비 무리가 보인다. 인계 명단의 건물 이름을 쓴다. 명단의 ‘서울지방검찰청’ 중 한 좌표는 이곳 광장을 가리킨다. 광장 쪽 창은 가로 26칸이다. 긴 창 사이에 짧은 창 아홉 줄을 낸다. 양 옆의 다섯 칸은 맨 윗줄에서 세 칸으로 줄어든다. 현관 기둥 여덟 개는 네모난 돌 위에 둥근 기둥을 놓는다. 누에다리 쪽 벽은 가운데 세 칸 중 한 칸이 넓고 양옆에 여덟 칸씩 있다. 대법원 쪽에서 본 현관 차양은 녹색이며 앞에 기둥이 두 개 더 있다. 다른 건물에 가린 북쪽 아래층은 사진 없음. 광장에는 세 발과 접힌 두 날개가 보이는 검은 조형물이 있다.

[삼환기업의 시공 기록](https://www.samwhan.co.kr/sm/02_business/view01?btype=case_ko&bunryu=2&idx=929&page=3) · [남쪽 정면 창과 현관](https://www.mt.co.kr/society/2026/05/13/2026051315261690146) · [남서쪽 모서리와 연결 통로](https://www.mt.co.kr/society/2026/04/02/2026040210140750174) · [동쪽의 좁은 벽](https://www.newdaily.co.kr/site/data/html/2023/11/27/2023112700121.html) · [광장에서 본 본관 전체](https://www.yna.co.kr/view/AKR20250926148251004) · [돌판 크기와 창호](https://www.yna.co.kr/view/AKR20090607057500004) · [남서쪽 현관 차양](https://www.newsis.com/view/NISI20260323_0021218509?nfp=main) · [누에다리에서 본 북쪽과 동쪽](https://www.fnnews.com/news/202510260700533792) · [광장 쪽 차양과 서울고등검찰청 두 건물](https://thetracker.co.kr/View.aspx?No=3920978) · [대법원 동쪽에서 본 차양 윗면](https://www.chosun.com/national/court_law/2023/05/02/YV5GKNR4ZVAYFP7WHWBMP6ZMKM/)

## 서울고등검찰청사 신관

조각 `-11_7` · `301945061`

지도 조각에서 실제 건물과 겹친 윤곽은 301945061이다. 공소청 연혁의 지상 15층과 대장의 76.75m를 적용한다. 서쪽의 긴 지붕 판과 비껴 선 남쪽 벽을 구분한다. 인계 명단의 건물 이름을 쓴다. 남쪽은 두 층을 이어 보이게 한 유리가 한 줄에 21칸, 서쪽은 5칸이다. 위끝은 각각 여섯 쌍과 세 칸이다. 저층 차양과 본관으로 향하는 유리 통로가 보인다. 북쪽은 누에다리 사진의 비대칭 배치를 쓴다. 동쪽 끝에는 창 세 칸을 더 넓은 간격으로 세우고, 가운데 좁은 창 둘이 통유리 한 줄을 감싼다. 서쪽에는 열 칸이 일곱 줄로 놓인다. 동쪽 옆벽과 나무에 가린 북쪽 저층은 사진 없음.

[서울광역공소청 연혁](https://www.spo.go.kr/site/highseoul/05/10502000000002018102506.jsp) · [신관 위치와 규모](https://www.news1.kr/society/court-prosecution/684745) · [본관 왼쪽의 신관과 앞쪽 통로](https://www.donga.com/news/Society/article/all/20201116/103985542/1) · [겨울철 서쪽 창과 남쪽 현관](https://v.daum.net/v/20260129174433742) · [남서쪽 창의 칸과 가로 띠](https://www.spo.go.kr/site/highseoul/05/10502000000002018102506.jsp) · [왼쪽 아래에서 본 앞벽](https://www.ohmynews.com/NWS_Web/View/at_pg.aspx?CNTN_CD=A0003140586) · [누에다리에서 본 북쪽의 세로창과 일곱 줄 창](https://www.fnnews.com/news/202510260700533792) · [대검찰청 너머 신관과 본관 위치](https://thetracker.co.kr/View.aspx?No=3920978)

## 경희대학교 본관

조각 `-6_-5` · `11230000253650`

1956년에 지은 중앙 석조전에는 원기둥이 14개 있다. 좌우의 동은 1975년에 더했다. 지상 폭 약 94m, 깊이 28m다. 조각은 높이를 27.6m로 추정한다. 북쪽에 있는 평화의전당은 이미 전용 모형이 있다. 학교가 기록한 중앙부 높이는 18.2m다. 세 사진에서 맞춘 계단 높이는 4.6m, 그 위 기둥 아래부터 처마까지는 약 18m다. 계단 양끝에 엎드린 돌사자를 놓는다. 중앙과 좌우의 세 박공은 부조 높낮이와 테두리만 줄여 표현했다. 서관 바깥은 한 층에 일곱 칸씩 네 줄이다. 서관과 동관의 앞 기둥 사이로 밑단의 둥근 아치가 보인다. 동관 옆벽은 도서관 뒤로 윗줄 일부만 보인다. 동관 옆벽 아래와 북쪽 뒷벽은 사진 없음. 계단 곁 비탈과 돌 난간은 계단 끝까지 넣었다.

[경희대 기록의 석조전과 증축 연도](https://give.khu.ac.kr/bbs/board.php?bo_table=Photos_05&wr_id=55) · [광장에서 본 세 박공과 전체 폭](https://www.ohmynews.com/NWS_Web/View/img_pg.aspx?CNTN_CD=IE002256315) · [분수 너머의 동·서관과 평화의전당 위치](https://news.unn.net/news/articleView.html?idxno=530598) · [중앙 기둥과 창, 측면 기둥](https://science.khu.ac.kr/display/user/main/view.do) · [계단 동쪽 난간과 돌사자 한 쌍](https://pnc.khu.ac.kr/) · [서쪽 돌사자와 서관 기둥머리](https://www.i-ez.net/Community/MagazineDetail2.html?p=14946) · [세 등과 주두, 박공의 장식](https://www.expedia.com/Kyunghee-University-Dongdaemun-gu.d553248621532769684.Vacation-Attraction) · [돌사자의 갈기와 앞발](https://give.khu.ac.kr/bbs/board.php?bo_table=Photos_05&wr_id=518) · [서쪽 창 네 줄과 양옆 지붕](https://www.newspim.com/news/view/20190412000811) · [서쪽 창 일곱 칸과 돌판 이음새](https://hort.khu.ac.kr/support/user/main/view.do) · [서관 앞 아치와 사각 받침](https://news.unn.net/news/articleView.html?idxno=567194) · [도서관 뒤로 보이는 동관 윗줄](https://v.daum.net/v/20241113104253955) · [서쪽 옥상 실외기와 난간](https://commons.wikimedia.org/wiki/File:KHU_Seoul_Campus.jpg)

## 경희대학교 중앙도서관과 중앙박물관

조각 `-6_-5` · `11230000232290` · `11230000232250`

1968년에 지은 석조 도서관의 남쪽 긴 동과 서쪽 날개가 직각으로 만난다. 뒤편 원형 부분의 중심은 정면에서 약 42m 들어가 있다. 건물 두 부분은 지도에 각각 26.08m와 26.55m로 나온다. 원형 부분 바닥이 약 4.6m 높다. 항공사진에서 흰 돔 둘레를 16칸으로 나눈 선을 확인했다. 서쪽 계단에서 남쪽으로 돌면 시계와 뾰족아치 출입구가 한 번 더 보인다. 두 면을 네 사진으로 맞추고 창틀 여섯 줄과 모서리 탑의 층띠를 나눴다. 서쪽 열다섯 쌍, 남쪽 열두 쌍의 창 뒤로 박공이 하나씩 솟는다. 남관 동쪽 끝 박공 밑에 창 한 쌍이 나무 위로 보인다. 원형 자료실에는 창 두 칸씩과 둥근 아치가 열여섯 번 이어진다. 두 항공 사진과 서관 정면을 맞췄다. 도서관 앞 길에서 시계탑 끝까지 약 31m, 뒤쪽 돔 끝까지 약 28m다. 동·북쪽과 원형 자료실 아랫부분은 사진 없음. 두 부분은 각자 번호로 세운다. 원형 자료실의 지면 기준이 4.64m 높아 그 차이만큼 조립 위치를 내려 두 지붕의 높이 차를 유지한다.

[경희대 중앙도서관 연혁](https://lib.khu.ac.kr/webcontent/info/55) · [경희대 원형 자료실의 위치](https://lib.khu.ac.kr/webcontent/info/40) · [서쪽 시계와 아치, 돌출된 모서리 탑](https://simply-korean.blogspot.com/2006/08/2006-8-19-day-22-in-korea-kyung-hee.html) · [남서 모서리 양쪽의 출입구와 시계](https://wikimapia.org/4291158/Central-Library-Central-Museum) · [서쪽 날개의 창과 돌기둥](https://media.khu.ac.kr/bbs/board.php?bo_table=univJubo&wr_id=35387) · [서쪽 계단과 기둥](https://touch.travel.qunar.com/comment/10158650353) · [창 두 개씩의 묶음과 뾰족한 끝](https://education.korea724.info/jp/%EA%B2%BD%ED%9D%AC%EB%8C%80%ED%95%99%EA%B5%90-%EC%A4%91%EC%95%99%EB%8F%84%EC%84%9C%EA%B4%80-82-2-961-0074.html) · [뒤쪽 돔 밑의 아치와 서쪽 날개 위치](https://commons.wikimedia.org/wiki/File:KHU_Seoul_Campus.jpg) · [도서관 서쪽 작은 박공과 남쪽 끝](https://www.newspim.com/news/view/20190412000811) · [남관 창과 작은 박공, 돔 밑의 창](https://v.daum.net/v/20241113104253955) · [서관 열다섯 쌍, 시계탑과 돔 높이](https://commons.wikimedia.org/wiki/File:KHU_Seoul_Campus.jpg)

## 고려대학교 본관

조각 `-8_-4` · `11290000195480`

약 69×21m의 H자 평면이다. 조각의 6층은 중앙탑의 층수다. 양옆은 3층이며 화강석 창틀 안에 위아래로 움직이는 창을 달았다. 천연 슬레이트 지붕의 경계와 지붕창 자리는 항공사진에 맞췄다. 명단의 좌표는 본관에 닿는다. 이름에 든 오픈스트리트맵 번호 787353492는 옆 건물이다. 본관은 183044140이다. 정면에서 양옆 긴 동의 창은 한쪽에 1·2·3·2·1칸씩 묶여 있다. 양 끝의 짧은 동은 세 방향에 박공이 있다. 바깥쪽 박공 아래 창은 세 칸이다. 광장부터 석재 탑 끝까지는 약 21.7m이고 조각 바닥부터 약 19.8m다. 임시 현수막은 달지 않는다. 뒤쪽 벽은 사진 없음. 중앙탑 꼭대기에는 짧은 돌 난간이 여섯 구간으로 나뉜다. 세로창을 한 겹 더 이어 600m 화면에서 층이 구분되게 한다.

[한국학중앙연구원 본관 기록](https://encykorea.aks.ac.kr/Article/E0003443) · [본관 위치와 윤곽](https://www.openstreetmap.org/way/183044140) · [인접한 건물의 번호](https://www.openstreetmap.org/way/787353492) · [광장에서 본 전체 폭과 양 끝 박공](https://www.dailysmart.co.kr/news/articleView.html?idxno=72298) · [현수막이 없는 중앙탑의 아치와 문양](https://creatrip.com/en/languagecourse/47) · [왼쪽 날개의 박공 셋과 옆면](https://www.korea.edu/kustory/en/artclView.do?artclSeq=28068&layout=unknown) · [오른쪽 날개의 측창과 옆문](https://www.koreajoongangdaily.com/korea/meet-the-president-korea-universitys-head-knows-globalization-first-hand/11736266) · [용마루와 옥상 경계](https://www.langsedu.com/short-term-korea) · [보훈문화 종합 포털 항공사진에서 왼쪽 뒤에 보이는 본관](https://culture.mpva.go.kr/pvData/intg/hrtg/5990) · [야간 광장에서 보이는 벽의 빛](https://www.kuvic.com/) · [왼쪽 박공과 석재 이음새, 가운데층 아치](https://www.flickr.com/photos/cc_photoshare/10753642995) · [광장 쪽 창 모양과 중앙탑](https://www.daito.ac.jp/education/international_relations/news/details_13_31836.html)

## 연세대학교 언더우드관

조각 `-17_-1` · `11410000463470`

1925년에 지은 폭 52m의 본관이다. 중앙탑은 5층 높이, 양옆은 지상 3층이다. 어두운 돌벽과 밝은 화강석 창틀, 좌우 돌출창, 납작한 아치 출입구, 슬레이트 박공지붕을 구분했다. 겨울 사진에서 양쪽에 네 짝 긴 창 두 줄과 두 짝 창 한 줄이 보인다. 네 사진에서 중앙탑의 높이는 계단 옆 지면부터 약 21m로 잡았다. 501번 표지가 있는 서쪽 박공에는 꼭대기의 작은 창과 위층 세 짝·한 짝·세 짝, 그 아래 두 짝짜리 창 세 묶음이 보인다. 중앙탑 서쪽은 네 짝 긴 창 양끝에 좁은 창이 한 짝씩 있다. 동쪽은 담쟁이 옆으로 드러난 중앙탑의 창까지 반영한다. 동쪽 박공 아래와 뒤쪽은 사진 없음.

[한국학중앙연구원 언더우드관 기록](https://encykorea.aks.ac.kr/Article/E0036828) · [겨울 정면의 창 배열과 탑 위 원형 문양](https://commons.wikimedia.org/wiki/File%3AUnderwood_hall.jpg) · [여름 정면의 세 갈래 계단과 난간](https://yonseibloggers.blogspot.com/2013/05/yonsei-in-color-written-and-drawn-by.html) · [중앙탑의 돌출창과 난간 상부](https://www.pinterest.com/pin/underwood-hall-yonsei-university--31314159883186571/) · [현관의 두 겹 아치와 유리문](https://www.koreatodo.com/yonsei-university) · [501번 건물 서쪽 박공과 중앙탑 옆의 여섯 창](https://www.ohmynews.com/NWS_Web/View/at_pg.aspx?CNTN_CD=A0002609669) · [동쪽에서 본 중앙탑 옆창, 아치 안쪽](https://h21.hani.co.kr/arti/society/society_general/29682.html)

## 언더우드가 기념관

조각 `-17_-1` · `11410000462540`

연세대 박물관은 전시실을 지상 1층과 지하 1층으로 구분한다. 폭 약 22m, 깊이 12m의 지붕 남쪽으로 작은 방이 더 나왔다. 남서쪽 지면은 건물 기준 높이보다 약 3m 낮다. 남쪽에는 지붕창 세 개와 흰 문, 양쪽에 깊이가 다른 다각형 창이 있다. 지붕마루까지의 높이는 계단 아래에서 약 9m로 추정했다. 동쪽 굴뚝 옆에 다락창과 방 창, 지하층 창과 실외기 두 대가 있다. 동쪽 돌출창은 모서리에 철제 사다리가 놓인 비스듬한 면과 흰 창틀이 있는 옆면이 나뉜다. 남서쪽 돌출창 밑의 담쟁이는 잎이 붉어진 사진을 참고했다. 서쪽 박공 아래와 북쪽은 사진 없음.

[연세대 박물관 기념관 층별 안내](https://museum.yonsei.ac.kr/museum/memorial/under_floor.do) · [남쪽 계단과 흰 문, 세 지붕창](https://www.korea.net/NewsFocus/Culture/view?articleId=178962) · [동남쪽 현관과 굴뚝, 아래층의 창](https://www.sdmcc.co.kr/Heritage/?bmode=view&idx=17897823) · [남서쪽의 얕은 돌출창과 처마](https://medium.com/%40yonsei/a-walk-into-yonsei-history-underwood-memorial-house-bbe668173658) · [동쪽의 굴뚝이 기초로 이어지는 모습](https://www.koreatimes.co.kr/lifestyle/trends/20210406/underwood-memorial-house-designated-cultural-heritage-site) · [서쪽 돌출창 아래의 창과 창살](https://www.chosun.com/culture-life/culture_general/2021/04/05/6V45OQML7ZDLRF2DEF73HCXIQM/)

## 이화여자대학교 이화캠퍼스복합단지

조각 `-16_-1` · `349149573`

이화동창회보가 기록한 폭 20m, 길이 230m의 중앙 통로를 따라 유리 벽과 스테인리스 차양이 마주 본다. 대한건축학회는 통로 범위를 250×25m로 소개한다. 조각에 그려진 안쪽 선은 약 230m다. 남쪽 입구의 지면은 기준면보다 5.1m 낮고 북쪽 계단 끝은 6.3m 높다. 이대학보 사진에 보이는 아홉 구간의 계단과 양쪽 출입구 1~10번을 나눴다. 계단 전체 높이는 사진의 통로 폭을 기준으로 약 17m로 추정했다. 화분은 두 개씩 스물한 쌍이다. 첫 구간의 가운데 받침이 그 양쪽보다 높다. 약 1.3m 간격의 차양 뒤에 수평 유리와 계단 반사색을 넣는다. 계단 직전 서쪽 벽에서 두 차양은 각각 세로 살 여섯 칸을 덮는다. 지형 표본보다 높은 북쪽 계단참은 뒤편 광장 끝에서 지면까지 낮췄다. 지하 외벽은 사진 없음.

[대한건축학회 이화여대 ECC](https://www.aik.or.kr/board/?_0000_method=view&ncode=a009&num=106&page=1) · [이화동창회보 137호 28쪽](https://cms.ewha.ac.kr/user/ewhaalum/ebook/pdf/137.pdf#page=28) · [남쪽 정문에서 보는 정원과 1·2번 출입구](https://biz.heraldcorp.com/article/10699453) · [이대학보 대계단의 구간과 5~10번 표지](https://inews.ewha.ac.kr/news/articleView.html?idxno=30096) · [중앙에서 보이는 3·4번 출입구](https://www.news1.kr/life-culture/general-cultural/3847065) · [서남쪽 위에서 본 지붕 산책로](https://www.secc.co.kr/ko/business/portfolio/all/137) · [아래에서 본 대계단의 화분과 벤치](https://designforbyofkorea.com/2014/04/22/ewha-campus-complex/) · [서쪽 벽의 창틀·차양·계단 끝](https://www.junglekey.fr/search.php?adv=1&lang=fr&query=ecc&region=fr&start=200&type=image) · [북쪽에서 본 9·10번 현관과 계단참](https://www.ohmynews.com/NWS_Web/View/img_pg.aspx?CNTN_CD=IE002121815)

## 서울대학교 정문

조각 `-16_10` · `11620000020590`

지도 조각의 11620000020590은 현재 차도 일부와 겹친다. 명단의 다른 번호인 오픈스트리트맵 419542255가 광장 위 금속 정문이다. 이 네 점으로 잰 폭 18.14m, 깊이 2.86m와 북쪽을 향한 방향을 쓴다. 기존 위치에서 동쪽 약 18m, 북쪽 약 9m다. 1978년에 세운 정문이다. 높이 17m라는 보도와 사진 다섯 장을 대조해 광장 위 약 16.8m로 정했다. 앞뒤 사선 두 줄 사이로 빛이 든다. 위쪽의 굽은 획과 오른쪽으로 뻗은 두 획은 하늘 쪽이 뚫렸다. 아래에서 쏜 따뜻한 조명이 안쪽 철판을 밝힌다. 정면 왼쪽 사진에서 보이는 기둥 왼쪽의 긴 철판과 오른쪽 사진의 모서리를 따라 기둥 양옆을 막았다. 광장 바닥에서 솟은 받침에 조명을 단다.

[보행 광장을 만든 뒤 정문 앞과 뒤](https://people.snu.ac.kr/70/10) · [서울대학교 정문의 변천사](https://www.snu.ac.kr/about/history/history_record?bbsidx=134457&md=v) · [광장 위 정문 윤곽](https://www.openstreetmap.org/way/419542255) · [서울대 제작자 인터뷰](https://bird.snu.ac.kr/story/67) · [중앙일보 정문 높이](https://www.joongang.co.kr/article/25099499) · [광장 앞에서 본 정문 전체](https://people.snu.ac.kr/70/10) · [뒷면의 조명과 안쪽 철판](https://m.haeahn.com/en/project/detail.do?prjctSeq=2851) · [왼쪽 앞에서 본 사선과 두 획](https://www.tinahsustudio.com/recentwork/as-trump-pushes-international-students-away-asian-schools-scoop-them-up) · [오른쪽 앞에서 본 두 사선과 조명](https://m.haeahn.com/en/project/detail.do?prjctSeq=2851) · [오른쪽에서 본 사선 안과 상단](https://www.yna.co.kr/view/AKR20250919117000004) · [광장 상공에서 본 세 구멍과 사선 사이 연결재](https://people.snu.ac.kr/70/10) · [밤에 위에서 보이는 빛](https://people.snu.ac.kr/70/10)

## 예술의전당 N스튜디오

조각 `-10_9` · `B0010000000RR8JVG`

오페라하우스 남서쪽 언덕의 ㄴ자 건물에 둥근 지붕 세 곳을 표시한다. 옥상에 나무와 풀을 심은 곳이 있다. 전체 폭은 약 82m이며 조각의 추정 높이는 10.74m다. 건물 중심보다 앞길은 약 6m 낮고 뒤쪽 비탈은 6m 높다. 개관 기록에 따라 지상 1층과 지하 1층으로 나눈다. 산 쪽 벽 사진 없음. 서울연구원 우면산 전경에 보이는 북서쪽 벽은 밝은 세로판이 깊이가 다른 창 세 곳을 감싼다. 북동쪽 벽 아래에도 긴 어두운 띠가 있다. 이 두 면의 가까운 출입구는 사진 없음. 앞길에서 옥상 정원까지 약 10.7m, 가운데 원통 지붕까지 약 16.5m로 추정한다. 조각은 3층으로 추정하지만 개관 기록과 건축물 현황에서 지상 1층과 지하 1층으로 확인했다.

[예술의전당 건물 안내](https://www.sac.or.kr/site/main/content/guide) · [서초구의 건립 순서](https://www.seocho.go.kr/site/seocho/04/10404020700002015070703.jsp) · [문화체육관광부의 개관 기록](https://www.mcst.go.kr/site/s_notice/press/pressView.jsp?pSeq=11271) · [우면산 아래 오페라하우스 뒤의 연습동 벽, 원통 세 곳과 뜰](https://data.si.re.kr/photo/06O04503Aa62000)

## 서울대학교 미술관

조각 `-16_10` · `11620000020570` · `11620000020540`

폭 약 24m, 길이 약 62m인 미술관을 경사면 위에 놓는다. 조각의 151동은 16m, 옆쪽 좁은 돌출부는 20.1m로 서로 다르다. 중앙부와 경사면 위에 떠 있는 부분, 지붕의 두 채광창을 구분한다. 건축도시정책정보센터가 기록한 높이는 17.575m다. 양 끝과 모서리 사진 일곱 장으로 맞춘 남쪽 진입 광장과 북쪽 지면의 높이 차는 약 7.4m다. 낮은 쪽 바닥을 기준으로 지붕 끝까지 약 24.9m다. 폭 262mm인 반투명 U형 유리 뒤로 비치는 흰 가새와 비스듬한 창, 반대편의 ‘MoA 서울대학교미술관’ 간판을 나눴다. 기울어진 밑면은 남서쪽에서 한 번 접힌다. 사방 외벽은 사진에서 확인했다. 경사면 아래쪽의 중앙 지지부 안쪽은 사진 없음. 남쪽 광장은 지붕 끝부터 보도까지 약 35m다. 조각 지면과 단차를 줄이려고 광장 가운데에서 보도로 내려가는 경사를 적용했다. 이 경사의 기울기는 추정치다.

[서울대 미술관 20주년 기록](https://www.snu.ac.kr/snunow/snu_story?bbsidx=171059&md=v) · [건축가의 경사면 설명](https://www.mamma.oma.nl/projects/seoul-national-university-museum-of-art) · [유리 제조사의 건물 사진](https://www.lamberts.info/en/project/national-university-museum-of-art/) · [건축도시정책정보센터 높이와 재료](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?num=163&page=1&tb=K) · [정면의 기울기와 가새](https://www.hankyung.com/article/202406209723i) · [남서 모서리와 현관](https://tripomatic.com/fr/poi/seoul-national-university-museum-of-art-poi%3A6720746) · [북쪽 간판과 다섯 단](https://v.daum.net/v/PuAQPD3IuZ?f=p) · [북서 모서리와 서쪽 창](https://www.lamberts.info/en/project/national-university-museum-of-art/) · [서쪽 유리와 꺾인 처마](https://www.lamberts.info/en/project/national-university-museum-of-art/) · [동쪽의 가새와 경사](https://www.aurum.re.kr/Bits/BuildingDoc.aspx?mm=4&num=163&ss=1) · [광장 쪽 문과 지지부](https://www.lamberts.info/en/project/national-university-museum-of-art/) · [서쪽 사다리꼴 창 세부](https://www.lamberts.info/en/project/national-university-museum-of-art/) · [좁은 창틀](https://www.lamberts.info/en/project/national-university-museum-of-art/) · [남쪽 진입 광장의 관목과 난간](https://www.lamberts.info/en/project/national-university-museum-of-art/)

## 한양대학교 신본관

조각 `-7_0` · `11200000510500`

한양대가 준공 직전에 발표한 지상 6층과 지하 1층을 기준으로 삼는다. 조각은 7층, 27.9m로 추정한다. 폭은 80m, 앞 중앙 돌출부는 16m다. 양끝의 지붕과 뒤쪽 설비 두 무리가 보인다. 역사관 쪽 광장에서 본 정면 두 장과 왼쪽 모서리 낮·밤 두 장으로 본체 약 27m, 두 단의 탑과 녹색 지붕 꼭대기 약 41.6m, 가는 장대까지 약 46m로 추정했다. 유리 위 석재 틀은 바깥쪽으로 한 층씩 낮아진다. 기단의 아치는 왼쪽 넷, 오른쪽 셋이다. 맨 위 양쪽 여섯 창 위로 작은 삼각 돌출부가 달린다. 뒤쪽 벽, 두 옆의 끝면은 사진 없음.

[한양대가 밝힌 신본관 층수](https://hypolicy.hanyang.ac.kr/front/community/news/student-news/view?id=184&page=7) · [신본관 자리](https://www.openstreetmap.org/way/187185124) · [한양대 102번 건물 안내](https://hyu.wiki/신본관) · [광장 정면과 중앙탑](https://commons.wikimedia.org/wiki/File:Hanyang_University_009.JPG) · [계단에서 보는 양 날개의 폭](https://historymuseum.hanyang.ac.kr/front/gallery/life/3/1) · [역사관과 함께 본 신본관](https://commons.wikimedia.org/wiki/File:Hanyang_admin_bldg.jpg) · [밤에 켠 탑과 창의 불빛](https://commons.wikimedia.org/wiki/File:Hanyang_admin_bldg_night_view.jpg) · [현관 오른쪽의 낮은 아치 세 개](https://historymuseum.hanyang.ac.kr/front/community/gallery/read?id=8338)

## 한양대학교 역사관

조각 `-7_0` · `11200000510640`

1956년에 돌로 지은 본관은 증축과 재건을 거쳐 역사관이 됐다. 지도에서 잰 남북 길이는 약 70m, 폭은 약 18m다. 조각은 높이 18m로 추정한다. 두 끝이 앞으로 나오며 녹색 경사지붕이 양 끝을 잇는다. 정면과 광장 모서리 등 사진 다섯 장을 맞춰 보니 양쪽 박공 끝은 약 21m다. 양쪽 끝에는 세로창 네 줄씩과 아치창 세 개씩, 안쪽 벽에는 둘씩 짝을 이룬 세로창이 보인다. 중앙 현관에 기둥 여섯 개와 난간이 있는 발코니를 둔다. 녹색 지붕에는 앞쪽의 삼각창 여덟 개가 보인다. 항공사진에서 보이는 뒤쪽 지붕의 작은 점은 창인지 구별되지 않는다. 원형 잔디밭의 사자상은 신본관과 역사관 앞에 하나다. 뒤 벽과 남쪽 끝 외벽은 사진 없음. 잔디는 받침 아래의 작은 원부터 반지름 약 10.5m인 바깥 테두리까지 광장 지면으로 낮춘다.

[한양대 역사관 연혁](https://historymuseum.hanyang.ac.kr/front/introduce/museum) · [옛 본관 위치](https://www.openstreetmap.org/way/187185123) · [위에서 본 역사관과 광장](https://duhochiast.edu.vn/dai-hoc-hanyang-594-26.html) · [광장에서 본 삼각창과 사자상](https://www.collegesimplified.in/post/hanyang-university-masters-review-2026-rankings-fees-admission) · [겨울 창틀과 서쪽 계단](https://www.news1.kr/life-culture/general-cultural/3567624) · [모서리에서 본 두 날개](https://commons.wikimedia.org/wiki/File:Hanyang_University_008_%28cropped%29.JPG) · [기둥과 발코니, 사자상의 갈기](https://www.sohu.com/a/700268986_121498830) · [신본관 옆의 북쪽 날개](https://commons.wikimedia.org/wiki/File:Hanyang_admin_bldg.jpg) · [현관 야간 조명](https://commons.wikimedia.org/wiki/File:Hanyang_admin_bldg_night_view.jpg) · [현관 입구의 역사관 표지](https://www.newshyu.com/news/articleView.html?idxno=156749) · [원형 잔디밭과 사자상 받침](https://ryugaku.myedu.jp/korea/school/hanyang3_report.html)

## 한양대학교 박물관

조각 `-7_0` · `11200000510530`

지도 조각은 약 19×45m, 16.56m에 지상 4층으로 추정한다. 박물관은 1979년 준공 때 지상 5층, 지하 1층으로 기록했다. 공업센터와 신본관 앞 역사관은 각각 다른 건물이다. 캠퍼스 109번이다. 학교 사진의 북쪽 입구는 붉은 벽돌 아치 세 개로 뚫렸다. 반대편 문도 벽돌을 둘렀다. 도로를 향한 긴 면은 세로 아치창 두 줄 사이에 요철 콘크리트와 석인상이 있다. 북쪽 모서리 사진 네 장에서 지붕 높이는 기준면 위 약 15.5m, 도로에서 약 16.3m로 측정했다. 남쪽 문 위쪽과 맞은편 동쪽 벽은 사진 없음. 남쪽 차양 밑면은 조각 기준면에서 약 3.5m다. 붉은 벽돌 띠 위로 벽의 작은 타일이 이어진다.

[한양대 박물관 준공 기록](https://museumuf.hanyang.ac.kr/front/introduction/history/history1978) · [공업센터 서북쪽 박물관](https://www.openstreetmap.org/way/187181233) · [도로에서 본 북쪽과 서쪽 전경](https://commons.wikimedia.org/wiki/File:Hanyang_University_012.JPG) · [109번과 긴 창 두 줄](https://brunch.co.kr/%40jen06/89) · [돌출부와 낮은 화단](https://commons.wikimedia.org/wiki/File:Hanyang_University_013.JPG) · [최근 한양대 입구 사진](https://www.newshyu.com/news/articleView.html?idxno=1018266) · [남쪽 입구의 아치와 표지](https://brunch.co.kr/%40jen06/89) · [반대편 현관의 옛 표지와 난간](https://commons.wikimedia.org/wiki/File:Hanyang_University_022.JPG) · [벽 앞의 석인상](https://commons.wikimedia.org/wiki/File:Hanyang_University_021.JPG)

## 건국대학교병원

조각 `-5_2` · `11215000057840`

높이 56.7m, 지상 13층이다. 병동 아래 차량 통로가 동쪽 출입구 앞을 지나 북쪽으로 이어진다. 검은 띠가 있는 상부와 푸른 유리 계단실은 건국대 사진과 대조했다. 낮은 유리동은 2024년과 2025년 사진을 따른다. 서쪽 끝은 사진 없음.

[외래센터 공사 범위](https://www.kuh.ac.kr/intro/bid/view.do?bbs_no=1091) · [남동쪽 병동 창과 현관 차양, 증축 전](https://leverageedu.com/universities/konkuk-university/courses/) · [2024년 저층 유리동 상단과 병동 간판](https://commons.wikimedia.org/wiki/File%3AKonkuk_University_Hospital_20241102_003.jpg) · [후문과 병동 아래를 통과하는 통로](https://zdnet.co.kr/view/?no=20200117115410) · [2025년 현관 위 유리동과 계단실](https://www.dailymedi.com/news/news_view.php?wr_id=928533) · [학교법인 사진에서 현관 가새와 차양 확인](https://foundation.konkuk.ac.kr/foundation/15164/subview.do) · [남쪽 상부에서 본 옥탑과 창](https://commons.wikimedia.org/wiki/File:%EC%A0%84%EA%B2%BD_%281%29%28%ED%95%84%EC%88%98%29.jpg)

## 건국대학교 박물관 상허기념관

조각 `-4_1` · `11215000152760`

붉은 벽돌 본체는 21.7×15.3m다. 정면은 아래위 두 줄에 여섯 창씩 낸다. 가운데 폭 4m의 현관은 두 층에 걸쳐 세 면에 아치가 있다. 국가유산청의 정면과 양쪽 사진에서 돌기단 아래까지 다시 쟀다. 현관 앞 벽돌 바닥에서 시계 중심은 약 11.3m, 꼭대기는 약 16m다. 복원 전 흑백 사진은 창 수를 정하는 근거에서 뺐다. 북쪽과 남쪽 벽은 각각 위층 창 다섯 개, 아래층 창 네 개와 중앙 문 한 곳이 보인다. 양옆에는 기단의 창과 짧은 바깥 계단, 빗물관을 둔다. 시계탑 양면에는 십자살을 넣은 원창이 있다. 뒤쪽 서벽은 사진 없음. 현관에서 약 9.3m 앞에 첫 계단이 시작해 16.7m 앞에서 아래 보도로 이어진다. 가로등 두 쌍과 북쪽 석탑, 녹색 표지판의 자리는 여섯 사진의 공통점을 맞춰 추정했다.

[국가유산청 복원 연혁과 외관](https://digital.khs.go.kr/heri/heriDetail.do?ctptNo=4411100530000&ctptUid=13898859679981301210) · [정면 창 열둘과 굴뚝, 시계](https://popkon.konkuk.ac.kr/news/articleView.html?idxno=20541) · [두 겹 아치와 돌 난간](https://popkon.konkuk.ac.kr/news/articleView.html?idxno=21160) · [두 구간의 계단](https://dpg.danawa.com/mobile/community/view?boardSeq=11&listSeq=2487057) · [모서리 원창과 아치, 기둥 머리](https://commons.wikimedia.org/wiki/File:KJH_6626.jpg) · [오른쪽 석탑과 모서리](https://mediahub.seoul.go.kr/archives/2003907) · [계단 옆 석탑과 표지](https://creatrip.com/ja/blog/14188) · [북쪽 벽 위층 다섯 창과 가운데 문](https://digital.khs.go.kr/heri/heriDetail.do?ctptNo=4411100530000&ctptUid=13898859679981301210) · [남쪽 계단과 기단창, 실외기 세 대와 원창](https://digital.khs.go.kr/heri/heriDetail.do?ctptNo=4411100530000&ctptUid=13898859679981301210) · [북동 모서리와 기단 돌, 창턱과 빗물관](https://digital.khs.go.kr/heri/heriDetail.do?ctptNo=4411100530000&ctptUid=13898859679981301210) · [현관 여섯 단과 기단 창살](https://digital.khs.go.kr/heri/heriDetail.do?ctptNo=4411100530000&ctptUid=13898859679981301210)

## 서울어린이대공원 숲속의무대

조각 `-4_1` · `11215000266580`

능동 숲속의무대는 2009년 5월에 문을 열었다. 서울시설공단의 무대 너비는 앞 28.7m, 뒤 22.1m이고 깊이는 18.7m다. 조각에는 높이 9.1m, 지상 2층으로 나온다. 항공사진에서 객석과 잔디가 북동쪽에 있다. 정면의 지붕막은 네 칸이고 가운데와 양끝의 굴곡이 다르다. 무대 높이는 약 1.3m, 막의 높은 끝은 약 13m로 추정한다. 뒤쪽 벽과 양옆 외벽의 사진 없음.

[서울시설공단의 무대 규격](https://www.sisul.or.kr/open_content/childrenpark/guidance/facility/rent.jsp) · [무대 앞 두 기둥과 흰 막의 네 칸](https://yeyak.seoul.go.kr/web/reservation/selectReservView.do?rsv_svc_id=S230623155414997735) · [객석에서 본 측면의 큰 아치와 지지대](https://yeyak.seoul.go.kr/web/reservation/selectReservView.do?currentPage=1&rsv_svc_id=S260308121941982925) · [무대 조명과 오른쪽 끝의 트러스](https://thefestival.co.kr/news/all/83) · [잔디를 사이에 두고 본 무대와 지붕](https://blog.naver.com/yhth27/223404681329)

## 서울어린이대공원 꿈마루

조각 `-4_1` · `11215000270070`

1970년 서울컨트리클럽 건물로 지었다. 2011년에 옛 구조를 드러내고 꿈마루로 열었다. 서울미래유산의 규모는 지하 1층, 지상 3층이며 조각의 높이는 11.2m다. 지붕 아래 네 기둥, 콘크리트 보가 드러난 입구와 긴 쪽의 둥근 벽, 경사로를 사진으로 확인했다. 항공사진에는 옥상에 긴 태양광판이 세 줄씩 두 구역으로 보인다. 북서쪽 입구 반대편의 짧은 면과 긴 벽의 바깥쪽 전경은 사진 없음.

[서울미래유산 건축 연혁과 규모](https://futureheritage.seoul.go.kr/futureHeritageMeet/futureHeritage/view.do?htNo=3330) · [서울시 건축 산책의 네 기둥과 구조](https://www.seoul.go.kr/story/architecture/2021/today_02.html) · [입구의 노출 보, 난간과 꿈마루 글자](https://www.seoul.go.kr/story/architecture/2021/today_02.html) · [입구 오른쪽 기둥과 담쟁이](https://data.si.re.kr/photo/06F02604Cd80000) · [기둥 두 쌍, 경사로, 둥근 돌벽과 조형물](https://www.bizhankook.com/bk/article/19902) · [입구 옆에서 본 위층의 깊이](https://mediahub.seoul.go.kr/archives/2004299) · [카페 글자와 원통형 외벽](https://www.yna.co.kr/view/AKR20201227023700004) · [기둥 사이가 빈 위층과 난간](https://mediahub.seoul.go.kr/archives/2004299) · [잔디 쪽에서 본 보와 담쟁이](https://data.si.re.kr/photo/06F02604Cd80000)
