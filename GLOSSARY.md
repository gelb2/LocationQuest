# LocationQuest 용어 사전

[정본](CANONICAL.md#문서-등급) · [LocationQuest PRD](PRD.md) · [문서 관계도](CANONICAL.md) · [용어 규칙](.agents/skills/write-locationquest-techdoc/references/numbers-terms.md#용어)

**정본·안내·기록·화면 문구는 이 표의 `쓰는 표기`를 쓴다.** 규칙의 내용은 `담당 정본`이 정하고, 이 표는 이름과 한 줄 정의만 둔다. `iOS 독자 풀이 필요`가 `예`인 말은 문서에서 처음 나올 때 괄호로 풀거나 이 표를 링크한다. 정본·안내를 고칠 때는 그 절의 `쓰지 않는 표기`를 쓰는 표기로 바꾸고, 인용한 사용자 원문은 그대로 둔다. 새 용어는 쓰는 변경과 같은 변경에서 행을 더한다.

| 쓰는 표기 | 쓰지 않는 표기 | 한 줄 정의 | 담당 정본 | iOS 독자 풀이 필요 |
| --- | --- | --- | --- | --- |
| 코스 | 루트 | 정한 순서로 장소를 도는 미션 묶음. 참가자는 코스 화면에서 다음 미션을 받는다 | [코스 작성](QUEST-COURSE-CANON.md#코스-정책) | 아니요 |
| 장소 | 스팟, POI | 장소 관리자가 승인해 공개한 실제 장소(다리·공원·도서관·문화유산·정류장 등) | [장소 데이터](PLACE-DATA-CANON.md#장소-스키마) | 아니요 |
| 미션 | 태스크 | 장소 하나에서 찍을 대상·사진 조건·제한 시간을 정한 지시. 참가자가 수락해야 시작된다 | [퀘스트 발급](QUEST-SYSTEM-CANON.md#4-사진위치마감-판정) | 아니요 |
| 퀘스트 | 없음 | 미션을 만들고 내려주는 시스템과 그 DB 행(`quest_*`)의 이름. 참가자 화면에서는 미션이라 부른다 | [퀘스트 발급](QUEST-SYSTEM-CANON.md) | 아니요 |
| 제안 | 추천 | 서버가 다음 미션을 참가자에게 보여 주는 것. 제안을 열람하는 동안 DB에 쓰지 않는다 | [퀘스트 발급](QUEST-SYSTEM-CANON.md#2-퀘스트-중복과-동일-코스-재현) | 아니요 |
| 수락 | 없음 | 참가자가 제안을 받아들이는 것. 서버가 수락을 저장할 때 시작·마감 시각을 고정한다 | [시간 제한·사진 접수](TIMED-QUEST-EVIDENCE-CANON.md#1-사용자-흐름과-마감) | 아니요 |
| 촬영 지점 | 촬영점, 촬영 포인트 | 미션 사진의 판정 기준 좌표. 반경 15m 안에서 찍은 사진이 자동 승인 대상이다 | [촬영 반경](QUEST-SYSTEM-CANON.md#촬영-반경과-메타데이터) | 아니요 |
| 시점 자리 | 촬영 지점(카메라 자리 뜻으로) | 3D 지도가 촬영 지점을 보여 줄 때 카메라가 서는 사람 눈높이 자리. 건물 정문은 8~22m 떨어진다 | [촬영 지점의 모습](design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) | 아니요 |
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
| 땅 조각 | 타일(3D 조각 뜻으로), 청크 | 광주시를 한 좌표계의 960m 정사각형으로 나눈 3D 지도 자료 단위. 광주시는 556개다 | [땅 조각](design/TERRAIN-DATA-CANON.md#땅-조각) | 예 |
| 구역 | 리전 | 코스의 촬영 지점을 담은 범위와 둘레 800m를 묶은 지도 자료. 2D 지도와 장소 표시에 쓴다 | [구역](design/RENDERING-STRATEGY-CANON.md#구역) | 아니요 |
| 레이어 파일 | 층(파일 뜻으로) | 구역·조각 자료를 종류별로 나눈 JSON 파일. 이름에 내용 SHA-256 앞 12자리를 담는다 | [지도 조각 전달](INFRASTRUCTURE-MIGRATION-CANON.md#지도-조각-전달) | 아니요 |
| 격자 칸 | 칸(크기 없이) | 공간을 일정 크기로 자른 단위. 늘 크기를 붙인다(`12m 고도 격자 칸`, `120m 격자 칸`) | [땅 조각](design/TERRAIN-DATA-CANON.md#땅-조각) | 아니요 |
| 조각 슬롯 | 칸(재사용 자리 뜻으로) | 다시 쓰려고 미리 만들어 둔 조각 자리. 오브젝트 풀링의 한 자리다 | [이어진 지도](design/RENDERING-STRATEGY-CANON.md#이어진-지도) | 예 |
| 보는 지점 | 없음 | 화면 가운데가 가리키는 땅. 조각을 받고 내리는 거리의 기준점이다 | [이어진 지도](design/RENDERING-STRATEGY-CANON.md#이어진-지도) | 아니요 |
| 그리는 끝 | 드로 디스턴스 | 3D 지도가 조각을 그리는 가장 먼 거리. 800~1,600m이고 안개가 가린다 | [안개와 그리는 끝](design/RENDERING-STRATEGY-CANON.md#안개와-그리는-끝) | 예 |
| 먼 땅 | 없음 | 그리는 끝 밖과 짓는 중인 조각 자리를 75m 높이 격자, 그림 한 장, 건물 상자로 메우는 땅(원경 프록시) | [먼 땅](design/TERRAIN-DATA-CANON.md#먼-땅) | 예 |
| 평면도 | 마스크(풀이 없이) | 물·피복·포장·도로면을 위에서 칠한 그림. 지면 셰이더가 읽어 길과 땅을 칠한다(지면 마스크 텍스처) | [길과 건물 1층](design/GRAPHICS-RENDERING-CANON.md#길과-건물-1층) | 예 |
| 주인공 모형 | 히어로 에셋 | 촬영 지점에서 미션이 찍으라고 한 물건을 둘레보다 자세히 만든 모형(hero asset) | [촬영 지점의 모습](design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습) | 예 |
| 화질 낮추기 | 다운그레이드 | 화면 갱신 간격 중앙값이 36프레임 동안 18.4ms를 넘으면 해상도부터 정한 순서로 낮추는 규칙 | [화질 낮추기](design/RENDERING-STRATEGY-CANON.md#화질-낮추기) | 아니요 |
| 탭 메모리 | 없음 | 아이폰 WebKit에서 지도를 연 탭 프로세스(WebContent)의 최고 메모리. 목표는 750MB 이하다 | [메모리와 끊김](design/RENDERING-STRATEGY-CANON.md#메모리와-끊김) | 예 |
| 메시 | 메쉬 | 삼각형 묶음과 그 재질. 화면에 그리는 물체 하나(mesh) | [모델 적층 순서](design/ASSET-BUILD-CANON.md#모델-적층-순서) | 예 |
| 정점 | 버텍스 | 3D 공간의 점 하나. 위치·방향·색 같은 값을 가진 삼각형의 꼭짓점(vertex) | [GPU에 올리는 것](design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것) | 예 |
| 텍스처 | 텍스쳐 | GPU에 올린 그림. 면에 붙여 색과 결을 준다 | [텍스처·재질 제작](design/ASSET-BUILD-CANON.md#텍스처재질-제작) | 예 |
| 재질 | 머티리얼 | 색·거칠기·금속성과 빛을 받는 방식의 묶음(material) | [텍스처·재질 제작](design/ASSET-BUILD-CANON.md#텍스처재질-제작) | 예 |
| 셰이더 | 쉐이더 | 정점과 화소의 색을 계산하는 GPU 프로그램 | [길과 건물 1층](design/GRAPHICS-RENDERING-CANON.md#길과-건물-1층) | 예 |
| 노멀맵 | 노말맵, 법선 맵 | 화소마다 면의 방향을 바꿔 평면에 요철이 있는 것처럼 보이게 하는 그림 | [텍스처·재질 제작](design/ASSET-BUILD-CANON.md#텍스처재질-제작) | 예 |
| 그림자 지도 | 그림자 맵, 섀도맵 | 해에서 본 깊이 그림. 그림자 위치를 계산한다(shadow map). 기본 2,048, 느리면 1,024 | [화질 낮추기](design/RENDERING-STRATEGY-CANON.md#화질-낮추기) | 예 |
| 그리기 명령 | 드로우 콜 | CPU가 GPU에 메시 하나를 그리라고 시키는 한 번(draw call) | [거리별로 그리는 것](design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) | 예 |
| 인스턴싱 | 없음 | 같은 모양을 위치만 바꿔 그리기 명령 한 번으로 여러 개 그리는 것 | [거리별로 그리는 것](design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) | 예 |
| LOD | 없음 | 멀리 있는 것을 단순한 모양으로 바꿔 그리는 것(level of detail) | [거리별로 그리는 것](design/RENDERING-STRATEGY-CANON.md#거리별로-그리는-것) | 예 |
| 밉맵 | 없음 | 텍스처를 반씩 줄여 둔 사본 묶음. 멀리 있는 면은 작은 사본을 읽는다 | [GPU에 올리는 것](design/RENDERING-STRATEGY-CANON.md#gpu에-올리는-것) | 예 |
| 다중 표본 | MSAA(풀이 없이) | 윤곽의 계단을 줄이려 화소마다 여러 점을 재는 방식. 화질 낮추기 5단계에서 끈다 | [화질 낮추기](design/RENDERING-STRATEGY-CANON.md#화질-낮추기) | 예 |
| 픽셀 배율 | DPR(풀이 없이) | 화면 점 하나에 그리는 화소 수. 기기 값과 2 가운데 작은 값으로 시작한다(`UIScreen.scale`과 같은 값) | [화질 낮추기](design/RENDERING-STRATEGY-CANON.md#화질-낮추기) | 아니요 |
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
