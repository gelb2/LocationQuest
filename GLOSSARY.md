# LocationQuest 용어 사전

[정본](CANONICAL.md#문서-등급) · [LocationQuest PRD](PRD.md) · [문서 관계도](CANONICAL.md) · [용어 규칙](.agents/skills/write-locationquest-techdoc/references/numbers-terms.md#용어)

**정본·안내·기록·화면 문구는 이 표의 `쓰는 표기`를 쓴다.** 규칙의 내용은 `담당 정본`이 정하고, 이 표는 이름과 한 줄 정의만 둔다. `iOS 독자 풀이 필요`가 `예`인 말은 문서에서 처음 나올 때 괄호로 풀거나 이 표를 링크한다. 정본·안내를 고칠 때는 그 절의 `쓰지 않는 표기`를 쓰는 표기로 바꾸고, 인용한 사용자 원문은 그대로 둔다. 새 용어는 쓰는 변경과 같은 변경에서 행을 더한다. 그래픽·엔진 용어는 Unity·Unreal 한국어 문서와 업계에서 쓰는 외래어 표기를 쓰고 처음 나올 때만 영어 원어를 괄호로 붙인다. 직역하거나 새 말을 지어내지 않는다. 프로젝트가 만든 말은 대응하는 업계 용어를 쓰는 표기로 두고 옛 말은 쓰지 않는 표기로 옮겼다. 표기 근거는 [Unity 한국어 매뉴얼](https://docs.unity3d.com/kr/current/Manual/DrawCallBatching.html)과 [Unreal 한국어 문서](https://dev.epicgames.com/documentation/ko-kr/unreal-engine/hierarchical-level-of-detail-in-unreal-engine)다.

| 쓰는 표기 | 쓰지 않는 표기 | 한 줄 정의 | 담당 정본 | iOS 독자 풀이 필요 |
| --- | --- | --- | --- | --- |
| 버텍스 | 정점, 꼭짓점 | 3D 공간의 점 하나. 위치와 노멀·UV·색 같은 값을 가진다(vertex, Unity 렌더링 통계의 Verts) | [GPU에 올리는 것](design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것) | 예 |
| 트라이앵글 | 삼각형 | 버텍스 3개를 이은 면. GPU가 칠하는 단위다(triangle) | [GPU에 올리는 것](design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것) | 예 |
| 트리스 | 삼각형 수 | 한 장면이나 메쉬의 트라이앵글 수(tris, Unity 렌더링 통계의 Tris, three.js `renderer.info.render.triangles`). 게임 쪽에서는 폴리곤 수와 같은 뜻으로 쓴다 | [거리별로 그리는 것](design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) | 예 |
| 폴리곤 | 다각형(모델 면 뜻으로) | 버텍스로 둘러싼 면(polygon). GPU는 모든 폴리곤을 트라이앵글로 나눠 그리므로 폴리곤 수 = 트라이앵글 수로 쓴다. 로우폴리·하이폴리도 이 뜻이다 | [모델 적층 순서](design/ASSET-BUILD-CANON.md#모델-적층-순서) | 예 |
| 코스 | 루트 | 정한 순서로 장소를 도는 미션 묶음. 참가자는 코스 화면에서 다음 미션을 받는다 | [코스 작성](QUEST-COURSE-CANON.md#코스-정책) | 아니요 |
| 장소 | 스팟, POI | 장소 관리자가 승인해 공개한 실제 장소(다리·공원·도서관·문화유산·정류장 등) | [장소 데이터](PLACE-DATA-CANON.md#장소-스키마) | 아니요 |
| 미션 | 태스크 | 장소 하나에서 찍을 대상·사진 조건·제한 시간을 정한 지시. 참가자가 수락해야 시작된다 | [퀘스트 발급](QUEST-SYSTEM-CANON.md#4-사진위치마감-판정) | 아니요 |
| 퀘스트 | 없음 | 미션을 만들고 내려주는 시스템과 그 DB 행(`quest_*`)의 이름. 참가자 화면에서는 미션이라 부른다 | [퀘스트 발급](QUEST-SYSTEM-CANON.md) | 아니요 |
| 제안 | 추천 | 서버가 다음 미션을 참가자에게 보여 주는 것. 제안을 열람하는 동안 DB에 쓰지 않는다 | [퀘스트 발급](QUEST-SYSTEM-CANON.md#2-퀘스트-중복과-동일-코스-재현) | 아니요 |
| 수락 | 없음 | 참가자가 제안을 받아들이는 것. 서버가 수락을 저장할 때 시작·마감 시각을 고정한다 | [시간 제한·사진 접수](TIMED-QUEST-EVIDENCE-CANON.md#1-사용자-흐름과-마감) | 아니요 |
| 촬영 지점 | 촬영점, 촬영 포인트 | 미션 사진의 판정 기준 좌표. 반경 15m 안에서 찍은 사진이 자동 승인 대상이다 | [촬영 반경](QUEST-SYSTEM-CANON.md#촬영-반경과-메타데이터) | 아니요 |
| 촬영 지점 카메라 위치 | 시점 자리, 촬영 지점(카메라 자리 뜻으로) | 3D 지도가 촬영 지점을 보여 줄 때 카메라가 서는 사람 눈높이 자리(camera pose). 건물 정문은 8~22m 떨어진다. 판정 좌표인 촬영 지점과 구분한다 | [촬영 지점의 모습](design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) | 아니요 |
| 촬영 세션 | 없음 | 수락한 미션에서 게임 카메라를 연 기록(`capture_sessions`). 마감과 연 시각 120초 뒤 가운데 이른 때 끝난다 | [API 계약](TIMED-QUEST-EVIDENCE-CANON.md#2-api-계약) | 아니요 |
| 사진 접수 | 업로드 완료(접수 뜻으로) | 서버가 사진 제출을 받아 접수 영수증을 남긴 상태. 파일 전송이 끝난 것과 다르다 | [제출 확정](TIMED-QUEST-EVIDENCE-CANON.md#4-제출-확정-트랜잭션) | 아니요 |
| 자동 승인 | 자동 통과 | 게임 카메라로 촬영 지점 15m 안, 위치 정확도 30m 이내, 촬영 전 30초 안에 잰 위치로 찍고 파일 검사를 통과한 사진을 서버가 승인하는 것 | [촬영 반경](QUEST-SYSTEM-CANON.md#촬영-반경과-메타데이터) | 아니요 |
| 운영자 심사 | 수동 검수 | 자동 승인 기준 밖의 사진을 사진 심사자가 승인·실패·재촬영 요청으로 판정하는 것 | [접수와 판정](QUEST-SYSTEM-CANON.md#접수와-판정) | 아니요 |
| 건너뛰기 | 스킵 | 공사·출입 통제·찍을 것 없음·위험한 길 가운데 사유를 골라 장소를 넘기고 다음 미션을 받는 것. 0점이고 한 번 다시 받을 수 있다 | [순위와 완료 기록](QUEST-SYSTEM-CANON.md#순위와-완료-기록) | 아니요 |
| 순위 | 랭킹 | 승인된 사진으로 센 참가자 순서. 걸은 속도는 쓰지 않고 상금이나 보상이 없다 | [순위와 완료 기록](QUEST-SYSTEM-CANON.md#순위와-완료-기록) | 아니요 |
| 참가자 등급 | 레벨, 등급(문서 등급과 섞일 때) | 찾은 장소 수에 따라 오르는 참가자 단계 | [코스 정책](QUEST-COURSE-CANON.md#코스-정책) | 아니요 |
| 동네 도장 | 배지, 스탬프 | 동네마다 코스 하나를 완주하면 받는 표시 | [코스 정책](QUEST-COURSE-CANON.md#코스-정책) | 아니요 |
| 겨루기 | 대결, 레이스 | 겨루기 주소로 같은 코스에 참가한 친구끼리 이름·찾은 수·걸린 시간을 서로 보는 기능 | [코스 정책](QUEST-COURSE-CANON.md#코스-정책) | 아니요 |
| 프로그램 | 이벤트, 캠페인 | 코스와 참가자를 묶는 운영 단위. 참가자로 등록되거나 공개 프로그램에 참가해야 미션을 받는다 | [프로그램과 참가자](OPERATOR-SECURITY-CANON.md#프로그램과-참가자) | 아니요 |
| 개인 코스 | 없음 | 참가자 AI가 만든 참가자 한 사람의 비공개 코스. 전체 순위·동네 도장에 넣지 않는다 | [개인 코스](USER-LLM-CANON.md#개인-코스) | 아니요 |
| 익명 계정 | 게스트 계정 | 닉네임·비밀번호로 가입하지 않고 그 브라우저에서 시작한 참가자 계정. 브라우저를 떠나면 다시 열 수 없다 | [익명 계정](WEB-ARCHITECTURE-CANON.md#익명-계정) | 아니요 |
| 휴대폰 점검 | 기기 테스트 | `/check` 한 화면에서 카메라·위치 권한, 3D 지도, 게임 동작을 확인하고 결과를 복사하는 점검. 미션 기록과 점수를 만들지 않는다 | [PRD](PRD.md) · 안내: [휴대폰 점검](FIELD-CHECK-GUIDE.md#휴대폰-점검) | 아니요 |
| 원천 자료 | 소스 데이터 | 장소 후보와 지도를 만드는 공공데이터·OpenStreetMap·건축물대장 파일. 원본 파일은 운영 DB에 넣지 않고 DB에는 이름·판본·SHA-256·이용 조건을 둔다 | [원천 자료 파이프라인](SOURCE-PIPELINE-CANON.md#받는-자료) | 아니요 |
| 원천 판본 | 버전(원천 파일 뜻으로) | 같은 데이터셋에서 받은 파일 하나. 받은 날과 SHA-256으로 구분한다 | [원천 판본](SOURCE-PIPELINE-CANON.md#원천-판본) | 아니요 |
| 두 번째 자료 | 교차 검증 자료 | 다른 데이터셋에서 종류가 같고 이름이 맞으며 15m 안에 있는 후보. 장소 관리자가 승인할 때 본다 | [검수와 공개](SOURCE-PIPELINE-CANON.md#검수와-공개) | 아니요 |
| 장소 특징 | 속성 | 장소의 시설·하천·정류장 번호처럼 미션이 찍게 할 수 있는 값. 확인 상태와 원천 파일 해시를 함께 저장한다 | [장소 특징과 행동 양식](SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식) | 아니요 |
| 현장 확인 | 실사 | 장소 관리자가 촬영 지점에서 특징을 보고 맞음·다름·없음을 기록하는 것. 확인한 특징만 미션에 쓴다 | [현장 확인](SOURCE-PIPELINE-CANON.md#현장-확인) | 아니요 |
| 특징 미션 | 없음 | 현장 확인한 장소 특징 하나를 찍게 하는 미션 | [장소 특징과 행동 양식](SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식) | 아니요 |
| 행동 양식 | 미션 템플릿 | 미션의 행동 계열과 사진 조건을 정한 틀(예: 시장의 지정 입구 표지판 촬영) | [장소 특징과 행동 양식](SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식) | 아니요 |
| 정류장 | 정류소 | 코스 장소로 쓰는 버스 정류장. 코스 하나에서 절반을 넘지 않는다 | [코스 정책](QUEST-COURSE-CANON.md#코스-정책) | 아니요 |
| 장소 그림 | 썸네일 | 촬영 지점의 3D 장면을 아침 빛으로 찍은 그림(`public/places`). 성공 화면에 쓴다 | [시각 디자인](VISUAL-DESIGN-CANON.md) | 아니요 |
| 운영 CMS | 어드민, 관리자 페이지 | 운영자가 `/admin`에서 장소·코스·사진·회원·프로그램을 다루는 화면 | [운영 CMS와 접근 제어](OPERATOR-SECURITY-CANON.md) | 예 |
| 최고관리자 | 슈퍼 어드민 | 운영자 계정, 운영 스위치, 프로그램과 초대 코드를 다루는 운영 역할 | [최고관리자 계정](OPERATOR-SECURITY-CANON.md#최고관리자-계정) | 아니요 |
| 장소 관리자 | 없음 | 장소 후보 승인, 장소 수정·중지, 현장 확인을 맡는 운영 역할 | [운영자 역할](OPERATOR-SECURITY-CANON.md#운영자-역할) | 아니요 |
| 사진 심사자 | 검수자 | 자동 승인 기준 밖 사진을 판정하는 운영 역할 | [운영자 역할](OPERATOR-SECURITY-CANON.md#운영자-역할) | 아니요 |
| 운영 스위치 | 킬 스위치 | 사고 때 최고관리자가 모든 코스의 새 발급과 장소 제보 접수를 멈추고 사진 자동 승인을 끄는 설정 | [운영 스위치](OPERATOR-SECURITY-CANON.md#운영-스위치) | 아니요 |
| 사진 검사기 | 워커 | 접수한 사진의 파일과 EXIF를 검사하는 실행기. 웹과 다른 DB 계정으로 접속한다 | [작업 임대](TIMED-QUEST-EVIDENCE-CANON.md#작업-임대와-시험-보상) | 예 |
| MCP | 없음 | AI 앱이 서버의 도구를 부르는 표준 연결(Model Context Protocol) | [권한과 도구](USER-LLM-CANON.md#권한과-도구) | 예 |
| 참가자 AI | 없음 | 참가자가 Claude·ChatGPT 같은 AI 앱을 MCP로 연결해 코스를 읽고 미션을 받는 기능. 이렇게 낸 사진은 운영자가 심사한다 | [참가자 AI](USER-LLM-CANON.md#ai-앱-수락제출) | 예 |
| 운영 MCP | 없음 | 운영자가 AI 앱으로 코스 초안을 저장하게 하는 MCP 연결. 게시는 사람이 한다 | [운영 MCP](USER-LLM-CANON.md#운영-mcp) | 예 |
| 3D 지도 | 3D 맵 | Three.js로 브라우저에서 매 프레임 그리는 광주시 지도. 품질 하한은 OPEN CRAB이다 | [렌더링 전략](design/RENDERING-STRATEGY-CANON.md#이어진-지도) | 예 |
| 2D 지도 | 2D 맵 | 3D와 같은 장면 자료를 북쪽을 위로 두고 픽셀 그림으로 그린 지도. 품질 하한은 헤비멕이다 | [2D 지도와 핀](design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀) | 아니요 |
| 헤비멕 | HeavyMach(본문에서 풀이 없이) | 2D 지도의 품질 하한으로 삼는 픽셀 게임 시리즈 원본(HeavyMach 1·2) | [그래픽 렌더링](design/GRAPHICS-RENDERING-CANON.md) | 예 |
| OPEN CRAB | 오픈크랩 | 3D 지도의 품질 하한으로 삼는 GameDevResearch 분석 원본 Three.js 장면 | [Three.js 제작·검수](THREEJS-ART-PRODUCTION-CANON.md) | 예 |
| WebGL | 없음 | 브라우저에서 GPU로 3D 그래픽을 그리는 웹 규격 | [Khronos 규격](https://www.khronos.org/webgl/) | 예 |
| HUD | 없음 | 조작 중 화면에 보이는 시간·상태 등의 정보(head-up display) | [화면 디자인](design/UI-CANON.md) | 예 |
| 광고 SDK | 없음 | 광고를 요청하고 응답과 재생 상태를 받는 개발 도구 | [Google 광고 배치 API](https://developers.google.com/ad-placement) | 예 |
| CPM | 없음 | 과금 노출 1,000회당 비용(cost per mille) | [근거: 광고판 수익화 조사](records/BILLBOARD-ADS-RESEARCH-20261210.md#월-수익-추정) | 예 |
| CPA | 없음 | 합의한 행동 1건당 광고비(cost per action). 메타모아에서는 광고 클릭 또는 브랜드 공간 입장을 센다 | [과금 규격](https://metamoa.com/ads/docs) | 예 |
| 광고 소재 | 크리에이티브(풀이 없이) | 광고판에 표시하는 이미지·모델·영상과 그 정보(ad creative) | [광고 거래 규격](https://iabtechlab.com/standards/openrtb/) | 아니요 |
| 네이티브 광고 | 없음 | 이미지·제목 등 공급사가 내려주는 소재를 승인한 배치에 맞게 조합하는 광고(native ad) | [OpenRTB Native](https://iabtechlab.com/standards/openrtb-native/) | 예 |
| 무효 트래픽 | 없음 | 봇·인위적 반복 등 집계와 과금에서 제외하는 활동(invalid traffic, IVT) | [MRC 지침](https://www.mediaratingcouncil.org/standards-and-guidelines) | 예 |
| 콘텐츠 보안 정책(CSP) | 없음 | 웹 문서가 불러오거나 실행할 수 있는 스크립트·프레임 등의 출처를 지정하는 규칙(Content Security Policy) | [MDN 콘텐츠 보안 정책](https://developer.mozilla.org/ko/docs/Web/HTTP/Guides/CSP) | 예 |
| 리퍼러 | 없음 | 브라우저가 요청을 시작한 문서의 주소. HTTP 헤더 이름은 Referer다 | [MDN Referer](https://developer.mozilla.org/ko/docs/Web/HTTP/Reference/Headers/Referer) | 예 |
| CDN | 없음 | 여러 서버에서 웹 파일을 제공하는 콘텐츠 전송망(content delivery network) | [MDN CDN](https://developer.mozilla.org/en-US/docs/Glossary/CDN) | 예 |
| GraphQL | 없음 | 서버가 제공하는 데이터와 연산을 클라이언트가 지정하는 요청 규격 | [GraphQL 명세](https://spec.graphql.org/) | 예 |
| 광고 지면 | 광고 인벤토리(풀이 없이) | 광고를 표시하고 노출을 보고할 수 있는 자리(ad inventory) | [메타모아 자리 규격](https://metamoa.com/ads/docs) | 예 |
| 유효 노출 | 방문 수, 고유 시청자 수 | 소재가 실제로 표시되고 면적·시간과 무효 트래픽 제외 기준을 통과해 집계된 횟수(valid viewable impression) | [IAB·MRC 지침](https://www.mediaratingcouncil.org/sites/default/files/Standards/In-Game%20Advertising%20Measurement%20Guidelines%2008-31-22.pdf) | 예 |
| 공급률 | 필레이트(풀이 없이) | 광고를 요청한 횟수 가운데 광고가 배정된 비율(fill rate) | [광고판 수익 추정](records/BILLBOARD-ADS-RESEARCH-20261210.md#월-수익-추정) | 예 |
| 프로그래매틱 광고 | 없음 | 시스템이 지면을 거래하고 광고를 배정하는 방식(programmatic advertising) | [OpenRTB 표준](https://iabtechlab.com/standards/openrtb/) | 예 |
| DSP | 없음 | 광고주가 여러 광고 지면을 구입하는 플랫폼(demand-side platform) | [OpenRTB 2.6](https://github.com/InteractiveAdvertisingBureau/openrtb2.x/blob/main/2.6.md) | 예 |
| SSP | 없음 | 광고 지면을 구매자에게 판매하는 플랫폼(supply-side platform) | [OpenRTB 2.6](https://github.com/InteractiveAdvertisingBureau/openrtb2.x/blob/main/2.6.md) | 예 |
| OpenRTB | 없음 | 광고 거래에서 입찰 요청과 응답을 주고받는 공개 규격(Open Real-Time Bidding) | [OpenRTB 표준](https://iabtechlab.com/standards/openrtb/) | 예 |
| OpenRTB Native | 없음 | 제목과 이미지 등 광고 소재를 구조화한 자산 데이터로 보내는 규격 | [Native 1.2](https://iabtechlab.com/standards/openrtb-native/) | 예 |
| VAST | 없음 | 동영상 광고 파일의 주소와 재생 추적 정보를 전하는 XML 규격(Video Ad Serving Template) | [VAST 원문](https://iabtechlab.com/standards/vast/) | 예 |
| Prebid.js | 없음 | 웹 지면을 여러 구매자에게 제시하고 광고 입찰을 비교하는 공개 JavaScript 도구 | [Prebid 문서](https://docs.prebid.org/dev-docs/getting-started.html) | 예 |
| 헤더 비딩 | 없음 | 광고를 표시하기 전에 여러 구매자에게 입찰을 받고 비교하는 방식(header bidding) | [Prebid 문서](https://docs.prebid.org/dev-docs/getting-started.html) | 예 |
| ads.txt | 없음 | 웹 사이트가 정식 광고 판매자 목록을 제공하는 파일(Authorized Digital Sellers) | [IAB Tech Lab 규격](https://iabtechlab.com/ads-txt/) | 예 |
| GLB | 없음 | glTF 장면의 구조와 모델 데이터 등을 담는 이진 파일 형식 | [Khronos glTF 규격](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#glb-file-format-specification) | 예 |
| WebXR | 없음 | 브라우저에서 가상현실·증강현실 기기와 상호작용하는 웹 API | [W3C WebXR 규격](https://www.w3.org/TR/webxr/) | 예 |
| iframe | 없음 | 한 웹 문서 안에 다른 웹 문서를 표시하는 HTML 요소 | [MDN iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe) | 예 |
| CSS3DRenderer | 없음 | Three.js 카메라에 맞춰 HTML 요소를 CSS 3D 변환으로 배치하는 렌더러. WebGL 메쉬와 깊이 정보를 공유하지 않는다 | [Three.js CSS3DRenderer](https://threejs.org/docs/#CSS3DRenderer) | 예 |
| CORS | 없음 | 브라우저가 다른 출처의 자원을 읽도록 서버가 허용하는 규칙(Cross-Origin Resource Sharing) | [MDN CORS](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) | 예 |
| 뒤로 가기 캐시 | BFCache(풀이 없이) | 브라우저가 문서와 실행 상태를 메모리에 보존했다가 뒤로 또는 앞으로 갈 때 복원하는 기능 | [MDN bfcache](https://developer.mozilla.org/en-US/docs/Glossary/bfcache) | 예 |
| p95 | 없음 | 잰 값의 95%가 그 값 이하인 95백분위수 | [프레임과 메모리 목표](design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) | 예 |
| 메쉬 | 메시 | 지오메트리와 머티리얼을 묶어 화면에 그리는 물체 하나(mesh). Unity·Unreal 한국어 문서는 메시로 적는다 | [모델 적층 순서](design/ASSET-BUILD-CANON.md#모델-적층-순서) | 예 |
| 지오메트리 | 모양 묶음, 모양 | 메쉬의 버텍스·트라이앵글 목록(geometry, three.js `BufferGeometry`). 코드 이름 `GeometryBatch`는 그대로 둔다 | [GPU에 올리는 것](design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것) | 예 |
| 텍스처 | 텍스쳐 | GPU에 올린 그림. 면에 붙여 색과 결을 준다(texture) | [텍스처·재질 제작](design/ASSET-BUILD-CANON.md#텍스처재질-제작) | 예 |
| 머티리얼 | 재질 | 색·러프니스·메탈릭과 빛을 받는 방식의 묶음(material) | [텍스처·재질 제작](design/ASSET-BUILD-CANON.md#텍스처재질-제작) | 예 |
| 셰이더 | 쉐이더 | 버텍스와 픽셀의 색을 계산하는 GPU 프로그램(shader) | [길과 건물 1층](design/GRAPHICS-RENDERING-CANON.md#길과-건물-1층) | 예 |
| 노멀 | 법선, 면 방향 | 면이 향하는 방향. 빛을 얼마나 받는지 정한다(normal) | [텍스처·재질 제작](design/ASSET-BUILD-CANON.md#텍스처재질-제작) | 예 |
| 노멀맵 | 노말맵, 법선 맵 | 픽셀마다 노멀을 바꿔 평면에 요철이 있는 것처럼 보이게 하는 텍스처(normal map) | [텍스처·재질 제작](design/ASSET-BUILD-CANON.md#텍스처재질-제작) | 예 |
| 섀도우맵 | 그림자 지도, 그림자 맵, 섀도맵 | 라이트 쪽에서 본 깊이 텍스처로 그림자 위치를 계산한다(shadow map). 기본 2,048, 느리면 1,024 | [화질 낮추기](design/RENDERING-STRATEGY-CANON.md#화질-낮추기) | 예 |
| 드로우콜 | 그리기 명령 | CPU가 GPU에 메쉬 하나를 그리라고 시키는 한 번(draw call). Unity 한국어 문서는 드로우 콜로 띄어 쓴다 | [거리별로 그리는 것](design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) | 예 |
| 깊이 버퍼 | 깊이 지도 | 화면의 픽셀마다 카메라에서 가장 가까운 면까지의 거리를 담은 값(depth buffer). 가림 판정에 다시 읽는다 | [광고판 시야 판정](records/BILLBOARD-ADS-INTEGRATION-20261212.md#실제-지도-측정) | 예 |
| 레이캐스트 | 없음 | 시작점에서 한 방향으로 뻗는 선에 어떤 물체가 닿는지 재는 방법(raycast) | [Three.js Raycaster](https://threejs.org/docs/#Raycaster) | 예 |
| 인스턴싱 | 같은 모양 반복 그리기 | 같은 메쉬를 위치만 바꿔 드로우콜 한 번으로 여러 개 그리는 것(instancing, three.js `InstancedMesh`) | [거리별로 그리는 것](design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) | 예 |
| LOD | 거리별 단순화 | 멀리 있는 것을 폴리곤이 적은 메쉬로 바꿔 그리는 것(level of detail) | [거리별로 그리는 것](design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) | 예 |
| 밉맵 | 없음 | 텍스처를 반씩 줄여 둔 사본 묶음. 멀리 있는 면은 작은 사본을 읽는다(mipmap) | [GPU에 올리는 것](design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것) | 예 |
| 프러스텀 컬링 | 절두체 컬링, 시야 밖 제외 | 카메라 시야(앞이 잘린 피라미드) 밖의 물체를 그리지 않는 것(frustum culling) | [거리별로 그리는 것](design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) | 예 |
| MSAA | 다중 표본 | 윤곽의 계단을 줄이려 픽셀마다 여러 점을 재는 안티에일리어싱(multisample anti-aliasing). 동적 해상도 5단계에서 끈다 | [화질 낮추기](design/RENDERING-STRATEGY-CANON.md#화질-낮추기) | 예 |
| DPR | 픽셀 배율, 해상도 배율 | 화면 점 하나에 그리는 픽셀 수(device pixel ratio, `UIScreen.scale`과 같은 값). 기기 값과 2 가운데 작은 값으로 시작한다 | [화질 낮추기](design/RENDERING-STRATEGY-CANON.md#화질-낮추기) | 아니요 |
| 동적 해상도 | 화질 낮추기 | 프레임 타임 중앙값이 36프레임 동안 18.4ms를 넘으면 렌더 해상도부터 정한 순서로 낮추는 규칙(dynamic resolution) | [화질 낮추기](design/RENDERING-STRATEGY-CANON.md#화질-낮추기) | 예 |
| 지형 타일 | 땅 조각, 조각 | 광주시를 한 좌표계의 960m 정사각형으로 나눈 3D 지도 자료 단위(terrain tile). 광주시는 556개다 | [땅 조각](design/TERRAIN-DATA-CANON.md#땅-조각) | 예 |
| 타일 슬롯 | 조각 슬롯, 칸(재사용 자리 뜻으로) | 다시 쓰려고 미리 만들어 둔 지형 타일 자리(오브젝트 풀의 pool slot). 지도를 열 때 16개를 만든다 | [이어진 지도](design/RENDERING-STRATEGY-CANON.md#이어진-지도) | 예 |
| 타일 스트리밍 | 받기·내리기, 이어 받기 | 스트리밍 원점 둘레의 지형 타일만 받고 멀어진 타일은 내리는 방식(tile streaming) | [이어진 지도](design/RENDERING-STRATEGY-CANON.md#이어진-지도) | 예 |
| 스트리밍 원점 | 보는 지점 | 화면 가운데가 가리키는 땅(streaming source, 카메라 타깃). 타일을 받고 내리는 거리의 기준점이다 | [이어진 지도](design/RENDERING-STRATEGY-CANON.md#이어진-지도) | 예 |
| 그리드 셀 | 격자 칸, 칸(크기 없이) | 공간을 일정 크기로 자른 단위(grid cell). 늘 크기를 붙인다(`120m 그리드 셀`) | [땅 조각](design/TERRAIN-DATA-CANON.md#땅-조각) | 아니요 |
| 하이트맵 | 높이맵, 고도 격자, 높이 격자 | 격자 점마다 높이를 적은 표(heightmap, DEM). 지형 타일은 12m 간격이다 | [땅 조각](design/TERRAIN-DATA-CANON.md#땅-조각) | 예 |
| 드로우 디스턴스 | 그리는 끝 | 3D 지도가 지형 타일을 그리는 가장 먼 거리(draw distance). 800~1,600m이고 포그가 가린다 | [안개와 그리는 끝](design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝) | 예 |
| 원거리 LOD 지형 | 먼 땅 | 드로우 디스턴스 밖과 짓는 중인 타일 자리를 75m 하이트맵, 텍스처 한 장, 바운딩 박스 프록시로 메우는 지형(far-field terrain proxy, HLOD와 비슷). | [먼 땅](design/TERRAIN-DATA-CANON.md#먼-땅) | 예 |
| 스플랫 맵 | 평면도 | 물·피복·포장·도로면을 위에서 칠한 지형 마스크 텍스처(splat map). 지면 셰이더가 읽어 길과 땅을 칠한다. 카메라 200m 안 타일은 고해상도 스플랫 맵을 쓴다 | [길과 건물 1층](design/GRAPHICS-RENDERING-CANON.md#길과-건물-1층) | 예 |
| 히어로 에셋 | 주인공 모형 | 촬영 지점에서 미션이 찍으라고 한 물건을 둘레보다 자세히 만든 모델(hero asset) | [촬영 지점의 모습](design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) | 예 |
| 익스트루드 | 돌출 | 바닥 외곽선을 높이만큼 밀어 올려 벽과 지붕을 만드는 것(extrude) | [모델 적층 순서](design/ASSET-BUILD-CANON.md#모델-적층-순서) | 예 |
| 웹 워커 | 작업 스레드 | 메인 스레드와 따로 도는 브라우저 스크립트 실행 단위(Web Worker). 타일 메쉬를 여기서 만든다 | [이어진 지도](design/RENDERING-STRATEGY-CANON.md#이어진-지도) | 예 |
| 레이어 파일 | 층(파일 뜻으로) | 구역·타일 자료를 종류별로 나눈 JSON 파일. 이름에 내용 SHA-256 앞 12자리를 담는다. 그래픽 용어가 아니다 | [지도 조각 전달](INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달) | 아니요 |
| 구역 | 리전 | 코스의 촬영 지점을 담은 범위와 둘레 800m를 묶은 지도 자료. 2D 지도와 장소 표시에 쓴다 | [구역](design/RENDERING-STRATEGY-CANON.md#구역) | 아니요 |
| 탭 메모리 | 없음 | 아이폰 WebKit에서 지도를 연 탭 프로세스(WebContent)의 최고 메모리. 목표는 750MB 이하다 | [메모리와 끊김](design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) | 예 |
| 운영 DB | 프로덕션 DB | Vercel이 관리하는 Neon PostgreSQL. 마이그레이션과 코스 등록은 조정자의 맥에서 소유자 연결로 한다 | [Vercel이 관리하는 Neon](INFRASTRUCTURE-MIGRATION-CANON.md#vercel이-관리하는-neon) | 예 |
| 마이그레이션 | 없음 | DB 구조를 바꾸는 번호 붙은 SQL 파일(`db/migrations`)과 그 적용. 드리즐로 적용한다 | [운영 DB 마이그레이션](INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션) | 예 |
| 소유자 연결 | 없음 | DB 구조를 바꿀 권한이 있는 연결(`LQ_NEON_*` 변수). 마이그레이션과 코스 등록에만 쓴다 | [DB 연결과 운영 출시](OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시) | 아니요 |
| 배포 보류(HELD) | 없음 | 운영 DB에 적용할 마이그레이션이 있는데 배포 스크립트가 직접 적용할 수 없어 main 배포를 멈춘 상태. 조정자가 적용한 뒤 보류를 푼다 | [배포에서 자동 실행](INFRASTRUCTURE-MIGRATION-CANON.md#배포에서-자동-실행) | 아니요 |
| 기준 폴더 | 메인 폴더 | LocationQuest 원래 저장소 폴더. 운영 배포는 이 폴더의 파일을 올린다 | [운영 DB 마이그레이션](INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션) | 아니요 |
| 작업 폴더 | 워크트리(풀이 없이) | 기준 폴더와 따로 브랜치 하나를 꺼내 둔 git 작업 트리(worktree) | [브랜치 관리](BRANCH-MANAGEMENT.md) | 예 |
| 조정자 | 오케스트레이터 | 담당 세션에 일을 나누고 병합·배포·운영 DB 변경을 맡는 세션 | [작업 규칙](AGENTS.md) · 안내: [조정자 안내](.agents/team/COORDINATOR.md) | 예 |
| 담당 | 없음 | server·product·graphics·cms로 나눈 작업 세션 하나. 문서 안 장 참조로 쓰지 않는다 | [작업 규칙](AGENTS.md) · 안내: [병렬 작업 지침](.agents/team/BRIEF.md#담당-파일-겹치면-충돌하므로-남의-영역은-고치지-않는다) | 예 |
| 루비얀카 | Lubyanka(본문에서 풀이 없이) | 커밋과 통합 후보를 실행 정답지로 검사하는 Git 훅 도구 | [작업 규칙](AGENTS.md#루비얀카) · 안내: [루비얀카 실행 절차](LUBYANKA-ORACLE.md) | 예 |
| 약식 FSD | FSD(풀이 없이) | 화면 코드를 `app`·`features`·`entities`·`shared` 네 계층으로 나누는 구조(Feature-Sliced Design의 줄인 판) | [약식 FSD와 의존성](WEB-ARCHITECTURE-CANON.md#약식-fsd와-의존성) | 예 |
| 정본 | 캐논, 원본 문서 | 규칙의 유일한 출처인 문서 등급. 같은 규칙은 담당 정본 한 곳에만 쓴다 | [문서 등급](CANONICAL.md#문서-등급) | 예 |
| 문서 등급 | 등급(문서 뜻으로 홀로) | PRD·정본·안내·기록 넷. 두 문서가 다르면 높은 등급을 따른다 | [문서 등급](CANONICAL.md#문서-등급) | 아니요 |
