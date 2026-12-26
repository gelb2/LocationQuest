# 종교 건물 외관

[정본](../../CANONICAL.md#문서-등급) · [LocationQuest PRD](../../PRD.md) · [그래픽 렌더링](../GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) · [지형 데이터](../TERRAIN-DATA-CANON.md#도시) · [Three.js 제작·검수](../../THREEJS-ART-PRODUCTION-CANON.md)

2026-12-27 · 서울 지도의 종교 건물은 제 종교의 모습으로 선다. 십자가와 종탑은 교회와 성당에만 달고, 돔·첨탑·초승달·일원상 같은 상징은 그 건물의 사진에서 확인한 것만 단다.

## 공용 모형의 종류

이름 있는 건물은 [종류 규칙](../../game-map/tools/factory/landmarks/instances.mjs)이 공용 모형을 고른다. 종교 건물은 [종교 규칙](../../game-map/tools/factory/landmarks/faith.mjs)이 먼저 이름을 본다.

| 이름 | 모형 | 지붕과 상징 |
| --- | --- | --- |
| 교회, 성당, 예배당 | `church` | 뾰족지붕, 종탑, 십자가 |
| 교회와 성당의 교육관·기념관·수련원 | `faith` | 평지붕, 상징 없음 |
| 정교회, 이슬람, 천도교, 원불교, 구세군, 후기성도 교회 | `faith` | 평지붕, 상징 없음. 전용 모형이 생기면 그것을 쓴다 |
| 이름으로 종교를 가릴 수 없는 종교시설 | `faith` | 평지붕, 상징 없음 |
| 절과 사당의 전각, 정자, 고택 | `hanok` | 기와지붕. 육각·팔각 정자는 추녀가 가운데로 모인다 |
| 3층부터의 절 | `temple` | 아래는 벽과 창, 맨 위에 기와지붕 |

- 건축물대장의 용도 '종교시설'만으로 교회 모형을 주지 않는다. 절과 이슬람 성원, 미술관도 같은 용도로 적혀 있다.
- '사'로 끝나는 이름은 절 목록이나 종교시설 용도가 있을 때만 절이다. 본사, 지사, 공사, 출판사, 기숙사는 절이 아니다.
- '사당'은 이름이 사당으로 끝날 때만 사당이다. 국회의사당, 사당동, 사당중학교는 제 용도의 모형으로 선다.
- 절과 사당의 전각에는 이름 간판을 걸지 않는다. 현판은 사진에서 글자를 읽은 전용 모형에만 단다.

나가 있던 공용 모형 4,935건을 이 규칙과 대조했고, 바꿀 92건은 [고칠 목록](../../game-map/tools/factory/models/links/faith.json)에 건물 번호, 지금 종류, 새 종류, 까닭, 근거로 적었다. 종교 건물·절·사당이 61건, 이름이나 용도를 잘못 읽은 그 밖의 건물이 31건이다. [시험](../../game-map/src/factory-faith.test.js)은 나가 있는 모형에 이 목록을 합친 결과에서 종교가 뒤바뀐 곳을 찾는다.

궁궐 전각 7건(경복궁 근정전·근정문, 창덕궁 인정전·연경당·부용정, 창경궁 명정문, 경희궁 흥화문)은 공용 전각이 행각의 마당까지 한 지붕으로 덮어 목록에 넣지 않았다. 궁궐 전용 모형이 맡는다.

## 절 전각의 부재

전각은 [부재 하나하나](../../game-map/src/world-real/factory/models/sights/temple-hall.js)로 짓는다. 기단과 계단, 초석과 기둥, 창방과 평방, 공포, 외목도리, 서까래와 부연, 기와지붕과 마루, 합각, 창호, 현판 순서다. 칸 너비, 기둥 높이, 출목 수, 지붕 모양(팔작·맞배·우진각), 합각이 시작되는 자리, 추녀가 들리는 높이, 창호, 색은 전각마다 다르게 받는다. 조각한 문짝과 벽화판, 합각의 상징, 마루 끝의 용머리는 [조각 부재](../../game-map/src/world-real/factory/models/sights/temple-carved.js), 돌 해태는 [돌짐승](../../game-map/src/world-real/factory/models/sights/stone-beast.js)이 그린다.

- 살창의 살, 조각판, 서까래 마구리는 가까운 모형에만 있다. 먼 모형은 벽과 문의 색, 처마와 용마루의 높이를 그대로 두고 면만 줄인다.
- 벽화와 조각은 색과 덩어리만 옮긴다. 사진에서 알아볼 수 없는 그림을 새로 그리지 않는다.

## 현판과 글자

현판 글자는 사진에서 읽은 차례 그대로 [획](../../game-map/src/world-real/factory/models/sights/plaque.js)으로 그린다. 오른쪽에서 왼쪽으로 쓴 현판은 그 차례를 지킨다. 읽지 못한 글자는 넣지 않고 판만 둔다.

## 성당과 교회의 부재

벽과 창, 문, 버팀벽, 처마 밑 벽돌 이빨, 경사 지붕, 십자가는 [성당 부재](../../game-map/src/world-real/factory/models/sights/church-parts.js)로 짓는다. 창은 벽을 뚫고 홍예, 안쪽 벽, 유리를 따로 놓는다. 십자가는 사진에서 자리를 확인한 곳에만 세운다.

## 둥근 부재

돔과 둥근 탑, 원뿔 지붕은 [회전체](../../game-map/src/world-real/factory/models/sights/round-parts.js)로 짓는다. 옆모습의 점은 사진에서 잰 높이와 반지름이다.

## 조계사 대웅전

우정국로에서 들어가는 [일주문](../../game-map/src/world-real/factory/models/sights/jogyesa.js)은 동쪽을, 대웅전은 남쪽을 본다. 대웅전은 정면 일곱 칸, 측면 네 칸, 바깥 다섯 출목의 팔작지붕 전각이다.

| 부위 | 크기와 수 | 마감 | 근거 |
| --- | --- | --- | --- |
| 기단 | 36 x 24.6m, 높이 1.6m, 사방 계단. 정면은 가운데가 막히고 양쪽에 좁은 계단이 있다 | 화강석 | 정면·동쪽 사진, 서울신문 |
| 정면 칸 | 3.97, 3.97, 4.87, 4.87, 4.87, 3.97, 3.97m | 두 짝 조각문(매화·소나무와 학·모란·대나무), 문 위 비천 조각판 셋 | 정면 사진, 문 사진 |
| 측면 칸 | 4.32m 네 칸. 앞에서부터 두 짝 문, 꽃판문, 꽃판 창과 벽화 두 칸 | 초록 문짝, 벽화판 | 동쪽 사진 |
| 기둥 | 높이 6.4m, 네모 돌 초석 1.2m, 정면 기둥마다 주련 | 검붉은 단청 | 정면·동쪽 사진 |
| 지붕 | 처마 40.4 x 27.3m, 추녀 끝 12.2m, 용마루 끝 19.6m | 회색 기와, 마루 끝의 용머리 | 항공 사진, 사진 두 장에서 푼 카메라 |
| 합각 | 붉은 세로 널, 지름 2.8m 금빛 고리와 점 셋(삼보륜) |  | 동쪽·남동쪽 사진 |
| 현판 | 大雄殿을 오른쪽에서 왼쪽으로. 앞으로 기울어 걸린다 | 검은 판, 금색 글자, 붉은 무늬 테두리 | 현판 사진 |
| 일주문 | 정면 세 칸 15.8m, 맞배지붕 19.4 x 11.4m, 현판 大韓佛敎總本山曹溪寺 | 붉은 기둥, 높은 돌 초석 | 일주문 사진 두 장, 항공 사진 |

사진 없는 면: 대웅전의 서쪽과 뒷면(서쪽은 동쪽과 같은 차례로, 뒷면은 신문이 적은 바깥벽 불전도를 벽화판으로 두었다), 일주문의 뒷면

사진과 읽을거리: [서울신문 2006-05-01](https://m.seoul.co.kr/news/plan/2006/05/01/20060501018001), [한국민족문화대백과사전](https://encykorea.aks.ac.kr/Article/E0076933), [남동쪽 사진](https://commons.wikimedia.org/wiki/File:Jogye-sa_Buddhist_temple,_Seoul_%285%29_%2841087136622%29.jpg), [동쪽 사진](https://commons.wikimedia.org/wiki/File:Jogyesa_Temple_%281509839597%29.jpg), [정면 사진](https://commons.wikimedia.org/wiki/File:Asia_Trade_Mission_%2815257719664%29.jpg), [문 사진](https://commons.wikimedia.org/wiki/File:Korea-Seoul-Jogyesa_Main_Hall_doors.jpg), [현판 사진](https://commons.wikimedia.org/wiki/File:Epigraph_on_the_Jogyesa_Main_Temple.jpg), [일주문 사진](https://commons.wikimedia.org/wiki/File:Jogye-sa_Temple.JPG), [일주문 정면 사진](https://commons.wikimedia.org/wiki/File:Jogye-sa_Buddhist_temple,_Seoul_%282%29_%2841087164662%29.jpg)

## 명동대성당

[명동대성당](../../game-map/src/world-real/factory/models/sights/myeongdong.js)(1898)은 북서쪽에 종탑을 세운 라틴 십자 평면의 벽돌 성당이다. 붉은 벽돌로 벽을 쌓고 부벽, 창 둘레, 계단탑, 정면 현관은 회색 벽돌로 쌓았다. 지붕은 연초록 동판이다. 건물 설정이 이 모형을 이름하면 [서울 명소 코드](../../game-map/src/world-real/seoul-landmarks.js)의 옛 성당 모형은 서지 않고 촬영 지점의 자리만 준다.

| 부위 | 크기와 수 | 마감 | 근거 |
| --- | --- | --- | --- |
| 평면 | 길이 68m, 익랑 폭 29m. 중랑과 측랑 여섯 칸(칸 너비 5.1m), 익랑 한 칸, 성단 한 칸, 다섯 면으로 접힌 앱스와 그 둘레의 낮은 회랑 | 붉은 벽돌 | 서울신문, 항공 사진 |
| 종탑 | 벽 폭 7m, 처마 31.9m, 첨탑 끝 46.7m, 십자가 끝 50.3m. 모서리 부벽은 네 번 물러난다 | 붉은 벽돌 벽, 회색 벽돌 부벽 | 정면·옆면 사진에서 푼 카메라 |
| 종탑의 층 | 아래에서부터 문, 두 짝 뾰족창(문턱 8.6m, 꼭대기 19m), 시계(22.9m), 미늘 단 종 층 창 두 짝(25.9~29.8m) | 회색 벽돌 둘레 | 정면 사진 |
| 첨탑 둘레 | 네 모서리의 닫집, 네 면의 박공창, 첨탑 중턱의 작은 지붕창 넷 | 초록 동판 | 정면·옆면 사진 |
| 중랑과 측랑 | 용마루 24.4m, 중랑 처마 20.1m, 측랑 지붕 10.9~14.45m, 측랑 지붕의 세모 지붕창 한쪽에 셋 | 연초록 동판 지붕 | 옆면 사진 |
| 창 | 칸마다 두 짝 뾰족창과 위의 둥근 창. 익랑 끝은 세 짝 창과 여섯 잎 둥근 창(폭 4.3m, 7.6~16.4m) | 어두운 유리, 회색 벽돌 살 | 옆면 사진 |
| 계단탑 | 종탑 양쪽의 팔각 탑 둘, 처마 22m, 고깔 끝 25.2m, 좁은 틈창 | 회색 벽돌, 초록 고깔 | 정면·남서쪽 사진 |
| 정면 문 셋 | 가운데 뾰족 아치 현관(박공 8.1m와 돌 십자가), 양쪽 옆문(상인방 3.4m). 옆문 위로 네잎 뚫린 비스듬한 난간 | 화강석 박공, 붉은 갈색 문짝 | 정면·문·남서쪽 사진 |
| 시계 | 지름 2.1m, 정면과 양옆 세 면 | 흰 테, 옅은 푸른 판 | 정면·옆면·남서쪽 사진 |
| 십자가 | 첨탑 끝의 고리 달린 쇠 십자가 하나, 현관 박공과 익랑 박공의 작은 십자가, 계단탑과 닫집 꼭대기 | 쇠, 돌 | 정면·옆면 사진 |

사진 없는 면: 앱스 둘레 회랑의 뒷면(창과 문을 두지 않고 벽과 부벽만 세웠다), 동쪽 옆면(서쪽 옆면과 같은 차례로 두었다)

사진과 읽을거리: [서울신문 2006-04-03](https://m.seoul.co.kr/news/life/2006/04/03/20060403018001), [정면 사진](https://commons.wikimedia.org/wiki/File:Myeongdong_Cathedral_facade_2024-03-18.jpg), [남서쪽 사진](https://commons.wikimedia.org/wiki/File:Myeongdongchurch2025.jpg), [옆면 사진](https://commons.wikimedia.org/wiki/File:Myeongdong_Cathedral_01.jpg), [정문 사진](https://commons.wikimedia.org/wiki/File:Main_Entrance_Door_to_Myeongdong_Cathedral.jpg), [벽돌 사진](https://commons.wikimedia.org/wiki/File:External_Detail_on_the_Myeongdong_Cathedral.jpg)
