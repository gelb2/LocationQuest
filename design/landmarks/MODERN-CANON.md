# 근대 건물과 관광코스의 곳

[정본](../../CANONICAL.md#문서-등급) · [PRD LQ-05](../../PRD.md#첫-시험-범위) · [3D 에셋 생성·적층·조립](../ASSET-BUILD-CANON.md#모델-적층-순서)

2026-12-27. 모형은 `game-map/src/world-real/factory/models/sights/`, 부위 표와 윤곽, 대조 기록, 연결표는 `game-map/tools/factory/models/`의 `json/`, `foot/`, `rounds/`, `links/modern.json`에 둔다. 명단의 번호는 검색에 쓴다. 연결표에는 같은 조각의 건물 층(`structures`)과 대조표(`facts`)에서 위치와 윤곽이 맞는 번호를 쓴다.

지도에 이을 17채는 `links/modern.json`에 둔다. 고치는 모형과 검수를 기다리는 모형은 `links/modern-next.json`에 둔다. 떨어진 건물에는 각각 모형을 둔다. 한 모형에 붙은 여러 번호를 합칠 때는 가려지는 건물마다 합친 윤곽이 덮는 면적의 비율이 0.9를 넘는지 확인한다. 20㎡ 미만의 작은 부속은 따로 구분한다.

평면 치수는 브이월드 GIS건물통합정보의 윤곽과 항공 사진의 5m 눈금에서 읽었다. 높이는 건물 대장과 사진으로 맞춘 모형 값이다. `사진 없음`인 면에는 확인된 윤곽과 마감만 쓴다. 사진 파일은 저장소에 두지 않는다.

창턱과 창 안쪽의 벽, 처마와 지붕, 기단과 벽은 경계에서 맞댄다. 뒤에 놓인 면은 마감 두께만큼 물리고 가려진 면은 덜어 낸다. [포개진 면 시험](../../game-map/src/factory-stacked.test.js)으로 가까운 모형과 먼 모형을 모두 검사한다. 같은 카메라로 찍은 두 그림은 색이 바뀐 화소를 센다.

## 한국은행 화폐박물관

`gis_buildings/11140000083330`(명단 끝 08333). 남동쪽에서 본 전체 폭 83m, 깊이 58.6m. [남동쪽 정면](https://commons.wikimedia.org/wiki/File:Bank_of_Korea_20070103.jpg)에 화강석 두 층과 돌기둥 현관, 박공 날개 둘, 지름 약 9.5m의 둥근 탑 둘이 보인다. 처마 11.5m, 난간 12.8m, 돔 20.71m, 첨두 약 24.8m다. 가운데 둥근 지붕 아래에는 정면 아치 셋과 옆면 아치 둘이 있다. 전시실 지붕에는 옆으로 빛을 받는 덮개 세 개가 솟아 있다. [한국은행 건물 소개](https://www.bok.or.kr/museum/main/contents.do?menuNo=700129)의 외관 두 층을 따랐다. 대장의 15층 60m는 옛 본관과 맞지 않는다. 항공 사진에서 뒤쪽 날개의 꺾이는 선과 가운데 지붕의 세 구획을 읽었다. [남대문로에서 본 지붕과 옆벽](https://commons.wikimedia.org/wiki/File:Namdaemun-ro,_Seoul.jpg)에는 지붕 아래 작은 창, 날개 안쪽 두 층의 창과 현관의 긴 차양이 보인다. 차양은 폭 8.2m, 높이 7.25m다. 현관 앞에는 기둥 두 개가 보이고 안쪽에 두 개가 더 있다. [남서쪽](https://en.advisor.travel/poi/Bank-of-Korea-Museum-8829)과 [북동쪽](https://korean.visitseoul.net/citycenter/한국은행-본관-화폐금융박물관/KOP002730)에서 본 창줄과 난간을 구분한다. [위에서 본 전경](https://creatrip.com/en/blog/10847)에 네모난 바탕 위의 세 번째 돔과 서남쪽 지붕창 둘이 보인다. [시가 공개한 사진](https://love.seoul.go.kr/articles/2863)에는 현관 계단과 양쪽의 굽은 경사로도 보인다. 북서쪽 뒷벽 사진 없음. 어두운 금속 박공 속에는 잎과 덩굴 무늬가 있고 꼭대기에는 반원 장식이 있다. 두 돔 아래에는 활처럼 휜 띠가 여럿 이어진다.

[서울시의 야간 전경](https://mediahub.seoul.go.kr/archives/2001308)에서 둥근 탑 창의 밝은 창턱과 어두운 창틀, 처마 아래의 세로 받침과 돌 사이 가로줄을 확인했다.

[국가유산청의 2015년 돔 사진](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=1331102800000)에서 둥근 탑의 처마와 돔, 첨두는 같은 축 위에 있다. 돔 바로 아래에는 둥근 몸통으로 좁아지는 녹색 지붕과 얕은 활 모양의 장식이 있다. [서남쪽 날개가 보이는 전경](https://marketin.edaily.co.kr/News/ReadE?newsId=03588326635546272)과 대조하면 날개 앞벽의 아래 창은 네 쌍이고 그 위에는 창 네 개가 있다. 지붕에 둥근 창 두 개가 달렸다. 모서리의 작은 탑은 처마 14.58m, 첨두 약 21.8m다. 그 옆 지붕은 처마 13.53m, 마루 약 18.9m다.

## 배재학당역사박물관

`gis_buildings/11140000160470`(명단 끝 16047). 24.2 × 16.8m. [서쪽 정면](https://commons.wikimedia.org/wiki/File:East_hall_of_Pai_Chai_school.JPG)에서 붉은 벽돌 두 층과 반지하, 흰 창틀, 박공 현관을 확인했다. 정면 사진에서 잰 처마는 9.61m, 정면과 옆면에서 맞춘 마루는 14.7m다. 가운데 지붕창은 양끝의 지붕창보다 30cm 높다. 창문은 양옆 두 쌍씩, 가운데 둥근 창 셋이다. 항공 사진에 긴 용마루의 앞뒤로 지붕창이 세 개씩, 굴뚝이 두 개씩 보인다. [서울 한양도성의 동관 사진](https://seoulcitywall.seoul.go.kr/board/B0008.do?act=read&bcaId=0&bpoId=1187&pageIndex=12)에서 동쪽 뒷면의 작은 박공과 지붕창, 양쪽 옆벽의 창을 확인했다. [국가유산청 사진](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=2331100160000)에는 맞은편 박공과 굴뚝이 보인다. 두 박공 모두 2층에 다섯 창, 다락에 두 쌍씩이다. 옆면과 뒷면 반지하 중 나무와 담에 가린 곳은 사진 없음. 서쪽 박공에는 펼친 책이 있고 그 아래에 배재학당역사박물관 현판이 걸렸다. 1층 돌 띠는 출입문 양쪽에서 끝난다.

동남쪽 모서리는 돌단 위에 가는 난간이 있다. 국가유산청이 2015년에 찍은 동관 배면 전경에서 가운데 작은 박공 아래에도 창이 두 개 보인다. 동쪽 1층과 2층은 쌍창이 다섯 쌍씩이다. 반지하 창에 빛이 들도록 돌단을 벽에서 띄운다. 양쪽 박공 면의 돌계단은 열 단이다. 아래 양 끝이 둥글고, 계단 옆에는 맞배지붕을 씌운 작은 나무문이 있다. 현관은 양옆 돌난간에 기둥이 세 개씩 보인다. 정면의 돌림띠에서 굵은 빗물받이가 내려온다.

## 서울시립미술관 서소문본관

`gis_buildings/11140000034050`(명단 끝 03405). 대장 윤곽 104 × 55.6m. [북쪽 정면](https://commons.wikimedia.org/wiki/File:Seoul_Museum_of_Art_(2014).jpg)의 갈색 타일 벽은 약 63m, 처마 15.2m, 중앙 18.8m다. 중앙의 큰 아치창 넷과 양쪽의 가는 쌍창이 보인다. 현관은 폭 15.6m, 높이 7.4m다. 둥근 문 셋과 그 위에 작은 아치를 이어 붙인 돌 띠가 있다. 항공 사진에는 앞의 긴 유리 지붕, 중앙의 밝은 지붕, 서쪽 녹색 방수 지붕과 두 채광부, 서쪽 끝의 좁은 연결부와 별동이 보인다. [한국관광공사 사진](https://english.visitkorea.or.kr/svc/contents/contentsView.do?vcontsId=87770)에서 동쪽 유리탑과 현관 측면의 아치, [맞은편 사진](https://www.esquirekorea.co.kr/article/61486)에서 서쪽 아치를 확인했다. 뒤 전시동의 옆면·뒷면과 별동 벽은 사진 없음.

동쪽 전시동 남쪽 모서리는 지도 지면이 건물 기준보다 1.64m 낮다. 벽을 기준 아래 2m까지 내린다. 중앙 창 네 개의 돌 테두리는 아치를 따라 겹으로 돌고 창틀 위에는 부챗살이 있다.

[서쪽의 통로](https://www.fnnews.com/news/202203301139495380)는 돌로 만든 낮은 경사로다. 모서리가 활처럼 휘었고 바깥 턱이 조금 솟아 있다. [북쪽 광장에서 본 모습](https://art.chosun.com/site/data/html_dir/2023/10/13/2023101302200.html)에서 아치 위 돌은 안쪽으로 여러 겹 꺾여 들어간다. 양쪽 입구 너머로 출입문이 보인다.

정면 계단 왼쪽 끝에서 지면은 건물 기준보다 23cm 낮다. 세 단의 윗면은 그대로 두고 받침을 기준 아래 42cm까지 내린다.

## 신세계백화점 본점 본관

명단의 `11140000000450`은 검색 번호다. 조각 `-13_-1`에서 윤곽과 위치가 맞는 건물은 `gis_buildings/11140000004500`이다. 60 x 52m, 본체 22.4m, 꼭대기 층 26.3m. 분수대를 보는 비스듬한 정면, 발코니 둘, 시계, 금빛 처마 조명, SHINSEGAE 간판. 근거: [정면](https://commons.wikimedia.org/wiki/File:Shinsegae_Department_Store_in_Seoul.jpg), [야간](https://commons.wikimedia.org/wiki/File:Shinsegae_Department_Store_Main_Store_at_night_01.JPG). 뒷면 사진 없음.

## 신세계 더 헤리티지

`gis_buildings/11140000120100`(명단 끝 12010). 대장에 더 헤리티지로 적힌 6층 29.12m 건물이다. 옛 조선저축은행의 북쪽 정면 폭은 41.6m, 동쪽 깊이는 32m다. [남대문로에서 본 두 건물](https://commons.wikimedia.org/wiki/File:Namdaemun-ro,_Seoul.jpg) 중 서쪽에 있다. 항공 사진에 옥상 가운데 뜰과 남쪽 연결부가 보인다. [국가유산청](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=2111100710000)은 옛 은행을 지상 5층으로 설명한다. [신세계 개관 자료](https://www.shinsegaegroupnewsroom.com/heritage-high-end-space-seoul/)에서 남쪽 흰 철판과 옥상 정원을 확인했다. [남쪽 출입구](https://www.mk.co.kr/news/business/11287559)는 수직으로 셋으로 나뉜 흰 판 아래에 검은 차양과 SHINSEGAE 글자가 있다. 양옆의 창은 왼쪽 세 개와 오른쪽 두 개가 한 줄을 이룬다.

[건축 기록](https://encykorea.aks.ac.kr/Article/E0006028)의 정면에는 홈을 낸 돌기둥과 처마 원판석 다섯 개, 양쪽 끝에 세로창 세 개씩이 있다. [중구의 건물 안내](https://www.junggu.seoul.kr/tour/content.do?cmsid=15027&contentId=3491)에서 보도와 문턱의 높이가 같음을 확인했다. [개관 때 동북쪽에서 본 모습](https://www.mt.co.kr/living/2025/04/09/2025040910173543181)을 보면 정면은 가운데 다섯 칸과 양 끝 한 줄씩이다. 동쪽 벽에는 쌍창과 세로창이 섞여 있다. [북쪽 야경](https://heypop.kr/n/125419/)에서 정면 기둥 넷과 옥상 유리방을 확인했다. 옛 은행 처마는 사진에서 약 27.3m로 읽었다. 옥상 유리방의 폭은 가운데 두 칸보다 긴 약 14m다. 높이는 처마와 지붕 뜰을 기준으로 약 4m로 잡았다. 처마 양쪽 끝까지 이어지는 돌 띠와 유리방 앞의 낮은 화단을 구분한다. [개관 때 공개한 서북쪽 야경](https://www.prnewswire.co.uk/news-releases/shinsegae-opens-the-heritage-where-culture-history-and-luxury-converge-in-the-heart-of-seoul-302425499.html)에서 서쪽 벽에 작은 원판석 넷이 보인다. 좁은 창 사이로 큰 창 두 줄과 가운데 문이 있고 남쪽 끝의 작은 창은 두 줄이다.

북쪽 옥상에는 네 줄 네 칸으로 흰색과 짙은색이 엇갈리는 무늬가 네 벌 있다. 가운데 뜰 양옆에는 초록색 구획이 있고 동쪽에 검은 격자, 서쪽에 설비가 모여 있다. 남동쪽 옥상 모서리는 둥글다. 항공 사진에서 확인한 윤곽과 색으로 구분했다. 북쪽 창은 가로 세 칸으로 나뉜다. 동북쪽 사진에서 동쪽 세로창은 비스듬히 봐도 창틀까지 보인다.

현관 양옆의 작은 차양은 위에서 시작해 바깥쪽으로 기울며, 창 하단과 창 사이 돌판의 가장자리가 앞으로 솟아 있다.

## 구 러시아공사관 탑

[정동의 옛 공사관](https://www.junggu.seoul.kr/tour/content.do?cmsid=15027&contentId=3444)에서 남아 있는 흰 탑을 세운다. 위치는 오픈스트리트맵의 `node/6072006686`과 `way/766091915`가 겹친다. 지도 윤곽은 약 8 × 8.6m다. [탑 높이](https://news.sbs.co.kr/news/endPage.do?news_id=N1004754312)는 15.5m다. [3층 창](https://www.kmib.co.kr/article/20180510500693)은 네 면에 두 개씩 있고 창 위가 반원이다.

[국가유산청의 공원과 뒷면 사진](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=1331102530000)에서 탑 몸체와 붙어 있는 낮은 벽을 구분했다. 사진에서 읽은 몸체는 약 4.63 × 4.68m, 3층 아래 돌림띠는 9.4m다. [공원 계단 쪽](https://www.ohmynews.com/NWS_Web/View/img_pg.aspx?CNTN_CD=IE003320381)에는 폭이 다른 두 문과 모서리의 얕은 홈이 있다. [남서쪽 작은 문과 북서쪽 뒷문](https://www.ohmynews.com/NWS_Web/Series/series_premium_pg.aspx?CNTN_CD=A0003035766)은 한 개씩이다. 뒷벽 한가운데로 물받이 홈통이 내려온다. 네 박공에 원형 장식과 가는 이빨 무늬가 있고 지붕 가운데는 항공 사진에서 짙게 보인다. [대한민국역사박물관 소장 사진](https://archive.much.go.kr/data/01/folderView.do?jobdirSeq=238)에서 북동쪽 벽의 회청색 반원문과 그 왼쪽의 짧은 벽, 돌계단을 읽었다. 공원 쪽 낮은 쇠울타리는 사진에 보이는 길이만 놓는다.

흰 탑과 잔존 벽의 아래에는 돌 기단이 있고 그 바깥에 흙마당이 남아 있다. 바닥 윤곽은 그 마당까지 포함한다.

북서쪽 홈통 아래 높이 약 5.4m에 탑 몸체와 뒤의 돌기둥을 두르는 두꺼운 띠가 있다. 뒤 계단은 경사진 땅 위로 두 단이 드러난다. 동쪽으로 이어지는 짧은 벽에도 기단을 잇는다.

[서울사랑의 북서쪽 사진](https://love.seoul.go.kr/articles/6023)에서 청동 홈통이 돌림띠의 바깥쪽으로 꺾여 기단에 닿는다. 북서쪽 돌기둥의 윗돌 아래와 그보다 한 단 낮은 곳에는 바깥으로 넓어지는 받침이 있다.

## 독립문

[한국민족문화대백과사전](https://encykorea.aks.ac.kr/Article/E0015980)과 [석재 기록](https://www.yna.co.kr/view/AKR20171115066200371)에 따르며 문 자체는 폭 11.48m, 깊이 6.25m, 높이 14.28m다. 지도에서 `osm/relation/10776430`이 차지하는 18.9 × 10.3m 전체와 구분한다. [국사편찬위원회](https://contents.history.go.kr/mobile/nh/view.do?levelId=nh_041_0050_0010_0010)의 기록대로 도심을 보는 남쪽에 한글, 북쪽에 한자를 새긴다. 양옆에는 태극기, 홍예의 이맛돌에는 오얏꽃이 있다.

독립문 앞의 [영은문 주초](https://encykorea.aks.ac.kr/Article/E0037622)는 윗받침돌 한 면마다 안상 두 개가 있고 석주의 네 모서리를 둥글게 깎았다. 두 주초의 지도 키는 `osm/relation/14390958` 하나다. [국가유산청](https://digital.khs.go.kr/heri/heriDetail.do?ctptNo=1331100330000&ctptUid=13898859673836200680)의 현재 유구 설명을 따른다.

[정면 전경](https://commons.wikimedia.org/wiki/File:독립문_정면_(2012).jpg)에서 주초 사이의 축과 문의 가운데를 맞췄다. 지도에 표시된 두 주초의 중심 간격은 7.3m다. [주초 가까이에서 본 사진](https://commons.wikimedia.org/wiki/File:Independence_Gate_(독립문)_-_panoramio.jpg)과 정면 전경에서 문 높이와 두 주초를 함께 재면 간격은 약 6.2m, 높이는 약 5.7m다. 모형에는 두 사진에서 읽은 값을 쓴다. [홍예 가까이](https://commons.wikimedia.org/wiki/File:독립문_정면_(2020).jpg)에서 붉은 벽돌 천장, 여러 겹의 받침과 둥근 돌기둥, 옆으로 엇물린 모서리 돌이 보인다. [옆면](https://commons.wikimedia.org/wiki/File:독립문_정측면_(2012).jpg)과 [뒤에서 본 모습](https://v.daum.net/v/20100517213711022)에서 돌난간과 모서리 네 곳의 둥근 머릿돌을 확인했다. 홍예 아래 폭은 약 5.07m, 아치 시작 높이는 7.7m로 읽었다. 통로 안쪽 왼편에는 계단으로 들어가는 작은 문이 있다. 안쪽 계단 위와 지붕 바닥의 세부 사진 없음.

항공 사진의 두 주초 사이에서 홍예로 이어지는 길이 보인다. 바닥 윤곽에는 이 길과 양옆의 잔디가 들어간다. 주초 두 자리는 따로 남긴다.

항공 사진에서 두 주초 앞 광장과 잔디의 경계는 문 앞 잔디의 지도 윤곽선에서 남동쪽으로 약 10.2m 떨어져 있다. 경사에 따라 돌길을 광장까지 잇는다. 가운데 길 너비는 약 2.5m다.

## 서대문형무소역사관

옛 서대문형무소의 [전시관과 옥사](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=1331103240000)는 동별로 둔다. 전시관은 건물 대장 `11410000402590`이고, `11410000341000`은 중앙사와 여기서 세 방향으로 뻗는 옥사다. 붉은 벽돌과 어두운 지붕을 쓴다. 현재 벽돌담은 [서울시의 2022년 사진 설명](https://mediahub.seoul.go.kr/archives/2003879)에 따라 4m로 둔다.

제10·11·12옥사의 긴 지붕은 항공 사진에서 세 방향으로 뻗는다. 대장 윤곽을 따라 긴 변의 길이는 36.7m, 55m, 43.9m로 맞췄다. 용마루를 가로지르는 밝은 지붕창은 각각 3개, 5개, 4개다. 중앙사에는 밝은 사각형 여섯 개가 두 줄로 놓여 있다.

전시관의 돌계단과 현관에 해당하는 6.36 × 3.3m 윤곽은 별도 번호 `11410000342590`으로 잡힌다. 앞 담의 팔각형은 `11410000402610`, 뒤 담의 팔각형은 `11410000402480`이다. [전시관](https://sphh.sscmc.or.kr/exhibit/exhibit01.php)과 [옥사](https://sphh.sscmc.or.kr/exhibit/exhibit02.php)는 역사관의 구분을 따른다.

전시관은 폭 30.43m, 깊이 18.72m다. 대장 높이 11.82m를 양쪽 끝으로 보고 [현관 쪽](https://usco.kr/pediaView?idx=38)에서 가운데 박공 꼭대기를 약 17.25m로 읽었다. 두 층에 걸쳐 양쪽 네 칸씩, 가운데에 큰 반원창 셋과 가는 창 여섯이 있다. 박공의 세로 홈 열세 줄 가운데 세 줄에 위가 둥근 구멍을 뚫었다. [돌계단 위](https://brunch.co.kr/%40%40bBoA/97)에는 기둥 두 개와 ‘서대문형무소역사관’ 글자가 붙은 차양이 있다.

[전시관 뒤](https://commons.wikimedia.org/wiki/File:Seodaemun_Prison_History_Hall_at_night.jpg)는 양쪽이 2.9m쯤 튀어나온다. 가운데 작은 박공 출입문 위로 넓은 창 하나와 좁은 창 넷이 있다. [마당에서 본 남동쪽](https://www.ohmynews.com/NWS_Web/Mobile/img_pg.aspx?CNTN_CD=IE003050753)은 벽기둥 사이 두 층에 창이 아홉 칸씩 난다. 항공 사진에 맞춰 긴 맞배지붕 세 줄과 그 사이 굴뚝 네 곳을 놓는다. [12옥사 위에서 본 전경](https://japanese.korea.net/NewsFocus/Culture/view?articleId=247602)에는 북서쪽 앞의 세로 창 네 칸과 벽기둥이 보인다. [서울시가 공개한 북서쪽 모서리](https://mediahub.seoul.go.kr/archives/2010425)에서 양쪽 끝과 1층까지 확인했다. 양층에 아홉 칸씩 창이 있고 홈통 세 줄이 내려온다. [뒷문 옆](https://my.trip.com/moments/detail/seoul-234-143035258?locale=en-MY)의 붉은 울타리와 경사로를 구분했다. 앞의 두 깃대에는 태극기와 하늘색 깃발이 걸려 있다.

[2024년 환기창 복원 설계도](https://www.g2b.go.kr/pn/pnp/pnpe/UntyAtchFile/downloadFile.do?bidPbancNo=20240734159&bidPbancOrd=000&fileSeq=12&fileType=&prcmBsneSeCd=07#page=24)에서 9·10옥사 본체의 길이는 각각 36.46m와 36.41m다. 9옥사 앞에 낮은 건물이 2.7m 더 붙는다. 각 동의 용마루 위에 낮은 맞배지붕이 3·3·5·4개씩 있고 한 지붕의 양쪽에 환기창 네 칸씩이 난다. 9·10옥사의 창은 회전창이고 11·12옥사의 창은 두 짝 미서기창이다. 9옥사 환기창 마루 높이는 복도 바닥에서 11.27m다. 10옥사의 두 지붕 높이는 복도 바닥을 기준으로 10.51m와 11.54m다. 마당은 그 바닥보다 약 64cm 낮다.

[9옥사](https://www.khs.go.kr/unisearch/images/history_site/1624964.jpg)와 [동쪽에서 본 마당](https://www.khs.go.kr/unisearch/images/history_site/1624958.jpg)에서 낮은 앞동, 양 끝의 좁은 두 칸과 가운데 반복되는 철창을 확인했다. [10옥사와 중앙사](https://commons.wikimedia.org/wiki/File:Overview_of_the_Old_Seodaemun_Prison_(구서대문형무소).jpg)의 뒤 계단은 회색 문으로 이어진다. 문 바로 위에 둥근 철창이 있다. 긴 벽의 양 끝은 1층 창의 위치가 가운데보다 높다. [태극기](https://commons.wikimedia.org/wiki/File:Seodaemun_Prison_Korean_flag.jpg)는 [두 동 사이](https://www.khs.go.kr/unisearch/images/history_site/1624959.jpg)에서 마주 보는 9옥사 북서쪽과 10옥사 남동쪽에 건다. [서울시 사진](https://mediahub.seoul.go.kr/archives/2003879)과 [앞동 가까이에서 본 사진](https://kr.trip.com/moments/detail/seoul-234-142700098/)에서 9옥사 앞동의 북서쪽 창 두 칸, 돌계단과 홈통이 보인다. [9옥사 뒤](https://story.ugyo.net/front/sub01/sub0103.do?chkId=S_MIW_4047)에는 회색 철문 왼쪽으로 작은 사각 창 둘이 있다. [대한민국역사박물관 소장 중앙사 사진](https://archive.much.go.kr/data/01/folderView.do?jobdirSeq=518)에는 북동쪽 2층에 창이 일곱 칸, 아래 문 양옆에 작은 창이 보인다. 남서쪽은 10옥사 끝에서 창 다섯 쌍과 낮은 별동의 문이 보인다. [중앙사의 옆문](https://mediahub.seoul.go.kr/archives/2011402) 위에는 길쭉한 창이 있고 회색 기와 사이에 반원형 지붕창이 보인다. 11·12옥사 중정 쪽과 중앙사 사이의 짧은 벽은 입면도에 나온 범위만 맞춘다.

지도 땅은 10·11옥사 끝에서 중앙사 기준점보다 각각 1.86m, 2.23m 높다. 두 동의 문턱이 묻히지 않도록 지도에 놓을 때 두 동의 바닥을 각각 1.5m, 1.93m 올리고 통로 아래를 연장한다. 9옥사의 앞동은 지면이 0.9m 낮아 돌계단 밑을 더 내린다.

9옥사 뒷문 앞은 기준점보다 약 0.87m 높다. 뒷문을 덮는 흙을 피하려고 본체의 바닥을 0.52m 올린다. 낮은 앞동은 기준 높이를 그대로 쓴다.

9~12옥사의 먼 모형에서는 두 층 사이의 가로 벽과 창 사이의 세로 벽을 구별한다. 세로 벽 196곳의 윗변을 처마 밑 벽과 잇는다. 600m 거리에서 각 창이 따로 보인다.

## 대한의원 본관

대장 `11110000150630`의 남쪽 정면은 약 46.3m, 깊이는 15.8m다. [건축 기록](https://encykorea.aks.ac.kr/Article/E0005688)의 4층은 시계탑을 포함한 높이다. [국가유산청](https://digital.khs.go.kr/heri/heriDetail.do?ctptNo=1331102480000&ctptUid=13898859675978300866)의 설명대로 본체는 2층이다. 두 날개의 우진각지붕, 가운데 시계탑과 차가 들어가던 현관을 구분한다.

[이규철의 실측 자료 분석](https://www.medhist.or.kr/upload/pdf/kjmh-25-1-1.pdf#page=30)에서 바닥 높이는 1층 0.816m, 2층 6.1m, 시계탑 계단실 10.688m다. [같은 자료의 표 4](https://www.medhist.or.kr/upload/pdf/kjmh-25-1-1.pdf#page=31)에 실린 창 높이는 2층 2.142m, 1층 진료실 2.617m, 수술실과 시험실 정면 2.996m, 수술실 옆면 3.263m다.

[남쪽 전경](https://commons.wikimedia.org/wiki/File:Daehan_uiwon.jpg)에서는 시계탑 양쪽에 작은 세모지붕 창 한 칸과 진료실 네 칸, 끝 박공의 쌍창이 보인다. [남동쪽](https://commons.wikimedia.org/wiki/File:Daehan_Hospital_(2025-01).jpg)에서 1층 창 위에는 아치형 벽돌과 밝은 쐐기돌, 2층 창 위에는 받침 두 개와 수평 인방이 보인다. [차가 들어가던 곳](https://mediahub.seoul.go.kr/archives/2006805)에 양옆으로 열린 아치와 둥근 기둥, 펜던트 등이 있다. [이름판](https://www.weeklyseoul.net/news/articleView.html?idxno=30047)은 왼쪽부터 ‘院醫韓大’다.

[국가유산청 사진](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=1331102480000) 중 1624757은 북동쪽이다. 동쪽에 3칸씩 두 줄, 북쪽에 나무 사이로 16칸의 윗창과 서까래 위 환기탑 둘이 보인다. 2021042010092600은 시계탑 남동쪽이다. 사방의 둥근 시계, 흰색 기둥, 태극 장식, 이중 난간과 굽은 지붕을 따른다. 사진으로 잰 시계 중심은 약 21.4m, 지붕 꼭대기는 약 25.3m, 피뢰침 끝은 약 27.4m다. 서쪽 아래층과 북쪽 양 끝에서 나무가 가린 부분은 사진 없음. 동쪽의 대장 11110000150700은 [동쪽 복도에 붙은 단층 건물](https://encykorea.aks.ac.kr/Article/E0005688)로, 본체 높이에 넣지 않는다.

[북쪽 출입구](https://creatrip.com/zh-CN/userblog/4446)는 시계탑 중심에서 동쪽으로 약 0.6m 떨어졌다. 두 짝 유리문과 양옆 고정창을 합친 폭은 약 4.1m다. 지름이 작은 기둥 두 개가 받친 붉은 금속 차양은 가운데가 둥글게 솟는다. 아래층 창은 사진에 보이는 동쪽 다섯 칸과 서쪽 세 칸만 낸다. [밝은 날의 남쪽 사진](https://mediahub.seoul.go.kr/archives/2017208)에서 보이는 지붕의 짙은 회색, 벽돌의 주황빛과 꼭대기 짧은 기둥의 밝은 돌을 따른다.

대장과 항공 사진에서 동쪽 별관은 너비 약 29.3m, 깊이 19.5m다. 북쪽 긴 몸체에서 남쪽으로 두 부분이 나오며 동남쪽은 모서리가 꺾였다. 본관 동쪽 벽까지 낮은 복도가 이어진다. [북동쪽 전경](https://www.khs.go.kr/unisearch/images/history_site/1624757.jpg)의 왼쪽 아래에서 별관의 북쪽 창 일곱 칸과 동판 지붕의 이음을 확인했다. 지도에 적힌 건물 높이는 5.2m다. 사진에서 잰 처마는 약 4.8m, 복도 용마루는 약 6.1m, 별관 용마루는 약 9.2m다. 화면 귀퉁이의 작은 사진에서 추정한 값이다. 별관 동쪽, 복도 북쪽과 남쪽 나무에 가린 창은 사진 없음.

본관과 별관은 대장 번호별로 따로 놓는다. 동쪽 복도는 별관에 포함한다. 벽이 본관 기단 안에서 끝나도록 맞춘다.

[본관 서쪽](https://www.khs.go.kr/unisearch/images/history_site/1624754.jpg)은 빗물받이 관 양쪽에 윗창이 세 칸씩 있다. [동쪽 아래층](https://www.khs.go.kr/unisearch/images/history_site/1624755.jpg)의 세 창과 [복도 앞 뜰](https://www.khs.go.kr/unisearch/images/history_site/2021042010092902.JPG)의 복도 두 창과 별관 두 창은 밝은 쐐기돌이 달린 아치다. 어두운 기단에는 작은 환기구가 있다. [북쪽 문](https://www.filmkorea.or.kr/location/location_view.jsp?id=11472) 위에는 둥근 차양 아래 세로 보와 붉은 테가 보인다.

[남동쪽 전경](https://www.khs.go.kr/unisearch/images/history_site/1624753.jpg)에 별관의 남서쪽 박공과 밝은 돌 테가 보인다. [남동쪽 모서리](https://www.khs.go.kr/unisearch/images/history_site/2021042010093002.JPG)의 꺾인 두 벽에는 세모난 돌 장식과 큰 쌍창, 위쪽의 짧은 창이 있다. [곁문](https://www.khs.go.kr/unisearch/images/history_site/2021042010093001.JPG)에는 회색 두 짝 문, 마름모 창살, 굽은 차양과 네 단 계단이 있다. 대장의 팔각형 모서리와 사진 속 계단을 맞춰 곁문을 남쪽 굴곡에 놓았다.

뜰에서 별관을 보면 서쪽 세 자리 중 복도 쪽 한 칸은 벽돌로 메웠다. 쐐기돌은 세 자리 모두 남았다. [모서리 사진](https://www.khs.go.kr/unisearch/images/history_site/2021042010093002.JPG)의 기단에서 위층 창까지 벽돌 단수를 비교해 솟은 부분의 처마를 약 7.2m로 추정했다.

## 구 서울대학교 본관, 예술가의집

대장 `11110000029240`의 49 × 24m 윤곽이 동숭길 3의 예술가의집과 맞는다. 오픈스트리트맵의 `way/750371347`도 이 자리를 가리킨다. 북쪽 현관을 기준으로 가운데가 앞으로 나오고 양쪽 날개가 남쪽으로 뻗는다. [건축 기록](https://encykorea.aks.ac.kr/Article/E0005841)에 따르면 외벽은 잔금이 있는 타일이며, 3층과 2층 부분이 만나는 평지붕이다.

[한국문화예술위원회](https://yearbook.arko.or.kr/arthouse/content/518)의 소개에 북쪽 현관 아케이드가 나온다. 항공 사진에서는 북쪽 현관과 양쪽 끝의 지붕 높이와 색이 다르다. 서쪽 날개 남쪽 전체는 어둡고 동쪽 날개의 남쪽에는 작은 사각형 지붕이 붙어 있다.

[북쪽 전경](https://www.ohmynews.com/NWS_Web/View/at_pg.aspx?CNTN_CD=A0002815449)에서 정면 중앙은 높이 약 12.5m, 그 위 계단실은 약 13.1m다. 서쪽으로 꺾인 곳에 네모창 세 칸과 곡면의 창이 보인다. 양쪽 날개 위층은 아치창이다. [공원에서 본 입구](https://www.ohmynews.com/NWS_Web/View/at_pg.aspx?CNTN_CD=A0002534321)는 정면 가운데 아치 위로 기 세 개와 둥근 창 세 개가 보인다. 옆으로는 [두 개의 아치](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=1331102780000)가 통한다. 계단 양쪽에 [둥근 화분](https://commons.wikimedia.org/wiki/File:Seoul_National_University,_Former_Main_Building_(20150926103931).jpg) 한 쌍, 보행로 입구에 [둥근 등](https://commons.wikimedia.org/wiki/File:구_서울대학교_본관(현재_예술가의_집).jpg)이 있다. 왼쪽 등기둥 명판에는 금색 문양과 ‘한국문화예술위원회’가 보인다. 오른쪽 명판의 문구는 읽히지 않는다.

[동쪽](https://www.khs.go.kr/unisearch/images/history_site/2021042015304601.JPG)에서는 가운데 창 하나가 두 층에 걸친다. 그 옆 [경사로](https://www.khs.go.kr/unisearch/images/history_site/2021042015304600.JPG)가 현관 옆 아치로 이어진다. 날개 끝 2층에는 아치창 네 칸, 3층에는 두 칸이 있다. [서쪽](https://www.khs.go.kr/unisearch/images/history_site/2021042015304502.JPG)에서는 꺾인 창의 세로 창살 두 개와 긴 차양 아래의 문, 테라스 지붕이 보인다. 양쪽 낮은 날개 난간 높이는 약 7.1m다. 동쪽 날개 남쪽 벽은 뒤뜰 사진의 난간 양쪽 끝에 맞춰 대장 선보다 37cm 안에 둔다. 작은 차양 아래에 옥상 출입문이 보인다.

[뒤뜰 동쪽 사진](https://www.khs.go.kr/unisearch/images/history_site/2021042015304301.JPG)과 [서쪽 사진](https://www.khs.go.kr/unisearch/images/history_site/1624892.jpg)을 빗물관에서 이어 위층 아치창 열세 칸을 센다. 양쪽 날개 안에서는 [서쪽 세 칸 가운데 문](https://www.khs.go.kr/unisearch/images/history_site/2021042015304302.JPG) 위에 [둥근 차양](https://www.khs.go.kr/unisearch/images/history_site/2021042015304300.JPG)을 얹는다. [본체 뒷문](https://www.khs.go.kr/unisearch/images/history_site/2021042015304200.JPG)은 유리 두 짝에 세로 손잡이가 있다. 건물 서쪽 끝의 남쪽 벽, 문이 하나 보이는 동쪽 낮은 지붕 아래의 1층 일부, 나무에 가린 서쪽 벽 남단은 사진 없음.

정면 사진에서 유리문 아래와 두 짝이 만나는 가운데에 가는 금속 테가 보인다. 경사로 양옆의 낮은 벽은 길이 끝나는 곳까지 이어진다.

## 경교장

[서울역사박물관](https://museum.seoul.go.kr/www/intro/annexIntro/annex_21/annex_21_02.jsp?sso=ok)이 소개하는 경교장이다. 대조표의 `ngii/B0010000000RCEI2D`와 지도에 남은 `osm/way/463189325`의 윤곽을 겹쳐 보았다. 남쪽 정면은 약 26.5m, 북동쪽 끝까지 깊이 약 15.9m, 대조표가 층수로 추정한 높이는 7.36m다. 항공 사진에서 지붕이 북쪽으로 두 갈래 뻗는다.

[건축가 김세연의 경교장](https://dkbhouse.com/bbs/board.php?bo_table=m02_01&wr_id=187)은 지하 1층, 지상 2층의 저택이다. 1층의 둥근 돌출창은 양쪽 세 칸씩이다. 왼쪽 돌출창 양옆에는 좁은 창이 하나씩 더 있다. [대한민국역사박물관의 2015년 경교장 전경, 동쪽과 전시 모형](https://archive.much.go.kr/data/01/folderView.do?jobdirSeq=599)을 함께 봤다. 2층은 서쪽에 사각창 다섯, 가운데 아치창 다섯, 동쪽에 사각창 셋이 있다. 흰색으로 테를 두른 지붕창은 여덟 칸이다. 가운데 현관은 바깥쪽에 원기둥 둘이 서고 벽 안쪽 나무문 앞까지 세 단이 있다. 동쪽 벽에서 북쪽으로 가면 돌출부에 문과 가로살이 달린 창 세 칸이 있다. [한국관광공사의 동남쪽 사진](https://www.koreatriptips.com/en/tourist-attractions/1913218.html)에서 동쪽 2층의 창 세 칸, 위아래 돌 테두리, 양쪽 빗물관과 낮은 울타리, 밝고 긴 벽돌을 확인했다. [2018년 정면 사진](https://www.ohmynews.com/NWS_Web/View/at_pg.aspx?CNTN_CD=A0002443737)과 [서울시의 야경](https://yeyak.seoul.go.kr/web/reservation/selectReservView.do?reSvc=Y&rsv_svc_id=S250514094636741415)에도 밝은 벽돌과 돌로 쌓은 아래쪽, 아치의 무늬, 처마 아래 작은 사각 받침이 보인다. 서쪽과 북쪽 벽은 사진 없음.

사진의 모서리와 창, 기둥을 대장 폭에 맞추면 처마 하단까지 약 9.6m, 높은 용마루까지 약 13.2m다. 전시 모형에서 현관 지붕은 앞벽에서 약 4m를 내밀었다. 동쪽 1층 동선은 건물 밖 병원 통로와 구별한다.

지도 지면은 현관 바깥에서 건물 중심보다 약 1.2m 낮다. 현관 세 단을 받치는 바닥은 지면 밑까지 내린다.

## 이화장

[이화장의 건물](https://korean.visitkorea.or.kr/detail/ms_detail.do?cotid=c83d8bb5-adeb-4f29-9da8-7937bc25606b)은 서향 본채와 동남쪽 언덕의 조각당으로 나누어 본다. 본채는 정면 7칸, 측면 6칸으로 지은 단층 팔작지붕이다. 안마당 양쪽 날개는 끝이 나란하지 않다. [조각당](https://mediahub.seoul.go.kr/archives/172867)은 정면과 측면이 각각 두 칸 반이며 맞배지붕 두 벌이 꺾여 만난다.

지도에서 본채는 `11110000036760`이다. 오픈스트리트맵 `way/416172068`과 지붕면 776563747~776563755가 가리키는 한옥이다. 그중 `way/776563753`은 남쪽 날개 지붕 한 면이 건물로 잘못 남은 것이다. 대장 `11110000036980`에 겹치는 `way/776569985`가 조각당이다. 항공 사진에서 서쪽을 향해 한 번 접힌 기와와 그 앞 좁은 마당을 확인했다.

본채 바로 북쪽 `11110000046670`은 폭 11.7m의 밝은색 지붕이다. 서남쪽 `11110000047550`은 약 12 × 15m의 별도 건물이며, 기와지붕의 마루가 짧다. 네 건물의 쓰임과 모양을 구분한다.

[위키미디어 공용의 항공 사진](https://commons.wikimedia.org/wiki/File:이화장.jpg)에서 본채의 양쪽 합각에는 흰 벽과 두 줄의 짙은 나무가 보인다. 동쪽 뒤에는 굴뚝이 있다. [안마당에서 본 왼쪽 날개와 정면](https://www.yna.co.kr/view/AKR20090304062300005)은 갈색 기둥과 검은 창호, 흰 회벽, 기단과 무늬 없는 서까래 끝으로 구분한다. 왼쪽 날개에 문 두 짝과 좁은 창 두 칸이 있다. 마당 정면에는 두 창 다음에 여닫이가 있다. [국가유산청 사진](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=1331104970000)의 1625107에서 보이는 흰색 서까래 끝과 검은 띠, 석단을 따른다. 지붕 너비는 약 24m이고 좌우 끝의 깊이 차는 약 3.6m다. 다른 궁궐 건물의 잡상과 단청은 이 주택 사진에 보이지 않는다.

조각당은 [국가유산청 사진 1625110](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=1331104970000)에서 ㄱ자로 꺾인 마루 아래 판문, 모서리의 격자문과 그 오른쪽 벽 위 작은 창이 보인다. 위에서 본 크기는 지붕 7.7 × 7.3m, 흰 벽과 기둥 약 6.5 × 5.9m다. 대장에는 서쪽 날개만 잡혀 있다. 두 날개의 위치는 지붕과 언덕길에 맞춘다.

마당이 있는 본채에서 사진으로 잰 지붕의 처마는 3.48m, 용마루는 5.33m다. 입구 쪽 단은 세 층으로 나뉜다. 지도 지면은 동쪽으로 갈수록 높아져 서쪽 축대와 돌계단이 필요하다. 항공 사진에 보이는 남쪽 벽의 창과 문을 따로 둔다. 북쪽 벽과 오른쪽 날개 안쪽에서 서쪽에 가까운 칸은 사진 없음. 조각당은 흰 벽 위에 짙은 띠를 두르고 서쪽 박공 아래에 작은 창 하나를 낸다. 조각당 동쪽 벽은 사진 없음.

본채 서쪽 언덕 아래 2층은 생활관이다. [국가유산청 사진 1625111](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=1331104970000)에서 아래층 처마와 위층 지붕의 테두리는 흰색이다. 위에서 보면 마루 길이가 약 3.3m이며 남쪽 계단 앞에 돌로 마감한 바닥이 있다. 서쪽 1층의 북쪽 끝에 가로창이 보인다. 대장 추정 높이는 8.2m다. 항공 사진에서 처마 두 층을 나누면 3.68m와 6.62m이며 마루는 약 9m다.

북쪽의 작은 별동은 [위에서 본 이화장](https://commons.wikimedia.org/wiki/File:이화장.jpg)에서 서쪽 끝에 세로로 나눈 창 하나가 있고, 남쪽 처마 아래로 어두운 부분이 셋 보인다. 회색 지붕은 양쪽으로 완만하게 기운다. 대장에는 2층이지만 사진에서 확인되는 위쪽 한 층과 기단만 둔다. 남쪽 아래쪽, 북쪽, 동쪽은 사진 없음.

생활관 남동쪽에서 보면 위층 남쪽 벽에 넓은 창 두 개가 보인다. 아래층에는 문 양옆에 넓은 창이 하나씩 있다. 동쪽 2층은 왼쪽과 가운데에 세로창이 보이며, 오른쪽은 나무에 가린다. 북쪽과 서쪽 위층, 나무 뒤는 사진 없음.

[대한민국역사박물관이 2015년 9월 14일 촬영한 이화장](https://archive.much.go.kr/data/01/folderView.do?jobdirSeq=601) 사진 중 본관 전경과 우측면에서 동쪽 용마루 양 끝의 솟은 기와와 남쪽의 흰 합각을 확인했다. 남쪽 벽은 서쪽 창 두 칸, 판문, 동쪽 창 두 칸과 끝의 좁은 문으로 나뉜다. 본관 안쪽 사진에서 마당 오른쪽 날개에 계단과 문이 보인다. 뒤쪽 산책로에서 보면 굴뚝 왼쪽에 띠창이 있고, 오른쪽은 긴 문짝 여럿과 작은 창이 이어진다. 항공 사진에서 굴뚝 윗면에 구멍 셋이 보인다. 생활관 전면 사진을 보면 아래층 문 양옆에 넓은 창이 있다. 조각당 뒤편 사진에는 검은 판문과 그 옆에 가로살이 촘촘한 문이 보인다. 높은 기단과 낮은 기단이 만나는 순서로 보아 북쪽 벽으로 추정한다. 현판 사진의 글자는 오른쪽에서 왼쪽으로 組閣堂이다.

본채 안마당과 조각당 지붕의 수키와 끝은 어두운 기와보다 밝게 보인다. 서까래의 흰 단면과 구별한다. 조각당의 판문 위에도 가로로 긴 나무가 한 줄 이어진다. 오른쪽 창 안은 가로살 두 개가 셋으로 나눈다. 생활관 지붕은 마루를 따라 밝은 줄이 이어지고, 아래쪽 흰 띠는 두 층의 기와 바로 아래에 있다.

북쪽 별동의 남쪽 창 세 개는 가운데 벽으로 나눈다. 터치 화면에서 유리가 그 벽을 덮지 않도록 유리와 벽의 깊이 차를 약 19cm로 둔다. 이 값은 모형에서 정했다.

## 서대문형무소 공작사

[2024년 배치도](https://www.g2b.go.kr/pn/pnp/pnpe/UntyAtchFile/downloadFile.do?bidPbancNo=20240734159&bidPbancOrd=000&fileSeq=12&fileType=&prcmBsneSeCd=07#page=24)의 공작사와 제13옥사는 대장 `11410000402560`의 건물 한 채다. 10옥사 끝과 11옥사 끝이 만나는 마당을 향한다. [한국민족문화대백과사전](https://encykorea.aks.ac.kr/Article/E0069354)은 공작사와 9~12옥사를 구별한다. 가로 30.7m, 깊이 10m다. 대장 높이는 10.98m다. [대한민국역사박물관의 공작사 사진](https://archive.much.go.kr/data/01/folderView.do?jobdirSeq=518)에서 용마루 끝받침까지는 약 11.26m다. 처마는 약 8.41m다.

마당 쪽 긴 벽은 두 층에 창이 여덟 칸씩 있다. 벽 사이에 붉은 벽돌 기둥과 검은 빗물관을 구분한다. 북서쪽 박공에는 흰 돌로 테를 두른 출입구와 돌계단이 있다. 윗줄은 큰 창 둘과 작은 창 셋이다. 아래쪽 큰 창의 창살은 차양 밑까지 이어진다. 사진에서 빗물관이 마당 쪽으로 꺾이는 자리와 박공 아래 밝은 돌 띠가 보인다. [전경 사진](https://www.teacherville.co.kr/ssam/contents/17507.edu)에서는 남동쪽 끝에도 작은 흰색 출입구가 보인다. 맞배지붕에 솟은 환기창은 없다. 뒤쪽 긴 벽과 남동쪽 박공의 세부는 사진 없음.

## 서대문형무소의 담과 망루

[서울시의 2022년 기록](https://mediahub.seoul.go.kr/archives/2003879)에는 높이 4m, 길이는 앞 161m, 뒤 214m라고 적혀 있다. [2010년 기록](https://mediahub.seoul.go.kr/archives/176416)에는 앞 79m, 뒤 208m로 나온다. 항공 사진에서 담의 두 끝을 대조하고 지도에 있는 선 `way/447956855`을 따라 각각 약 157.3m, 213.8m를 잇는다. 동서 끝을 서로 잇는 측면은 이 두 벽돌담의 길이에 들어가지 않는다.

[바깥에서 본 정문](https://www.ohmynews.com/NWS_Web/View/at_pg.aspx?CNTN_CD=A0002780005)은 너비 약 9m, 높이 7.4m다. 좌우가 한 번 꺾인 박공 아래에 아치가 있는 회색 철문과 양쪽의 작은 문이 있다. 돌 아치의 ‘서대문형무소역사관’ 글자는 곡선을 따른다. [안쪽](https://commons.wikimedia.org/wiki/File:Main_Entrance_of_The_Old_Seodaemun_Prison_(구서대문형무소).jpg)은 밝은 회색 창틀을 댄 팔각 망루와 작은 매표 창구가 보인다. [정문 앞 보행로](https://commons.wikimedia.org/wiki/File:The_Old_Seodaemun_Prison_(구서대문형무소).jpg) 쪽에는 빗물막이를 얹은 벽기둥이 늘어서 있다.

정문 망루는 대장 `11410000402610`의 지름 약 3m, 사진 높이 약 10.2m를 쓴다. 뒤쪽 망루는 대장 `11410000402480`의 3.7m × 3.7m, 높이 8.17m다. [서대문구 안내도](https://www.sdm.go.kr/downloadFile.do?path=%2Fckeditor%2FFiles&saveFileNm=20190924_11399860953695527.pdf#page=2)에서 두 망루 윗부분 여덟 면에 창이 있음을 확인했다. 높이 차가 큰 뒷담은 지면에 맞춰 단을 나눈다.

정문 바깥쪽의 네 기둥 위와 발치에 돌을 댄다. 망루는 팔각형이고 윗창은 두 줄로 여는 흰색 창짝이다. 안에서 보이는 오른쪽 한 면은 짧은 창이다. 서울시 안내와 정문 앞 사진으로 확인한 담의 양쪽 솟은 구간과 사선으로 쌓은 벽기둥 윗면을 따른다. [국가유산청의 안쪽 사진](https://www.khs.go.kr/cha/SearchKindOpenapiDt.do?ccbaCpno=1331103240000)에서 오른쪽 작은 문이 열려 있고 왼쪽은 닫혀 있다. 매표소 옆에는 흰색 벽과 작은 철문이 있다. 망루 밑 두 귀퉁이에는 빗면을 낸 받침과 벽돌을 층층이 내민 띠가 있다.

[담장 밖에서 본 뒤 망루](https://balgil.tistory.com/entry/서대문-독립공원-역사관)의 기단과 외벽, 돌출 바닥, 난간과 지붕 모서리 14곳을 맞췄다. 몸통 너비는 약 2.98m다. 높이 5.18m에서 폭 4.86m의 흰 팔각 바닥이 몸통을 두른다. 그 위에 높이 0.98m의 검은 철제 난간을 세운다. 바깥에는 세로로 긴 작은 창과 빗면이 있는 벽기둥이 보인다. [한센병사 쪽](https://lovetravellingblog.com/2018/07/19/day-5-seodaemun-prison-and-bukhansan-national-park/)에서는 창이 세 면에 걸쳐 이어진다. 안쪽 아래는 사진 없음.

안쪽 사진에서 정문 오른쪽의 열린 통로와 망루 밑 회색 문을 한 줄의 흰 벽이 감싼다. 흰 벽 높이는 약 3m다. [보도 쪽 사진](https://commons.wikimedia.org/wiki/File:The_Old_Seodaemun_Prison_(구서대문형무소).jpg)에서는 담과 두 망루를 따라 흰 줄눈과 빛이 바랜 벽돌이 섞여 보인다.
