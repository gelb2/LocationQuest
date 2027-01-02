# CMS 납품 점검표

[안내](CANONICAL.md#문서-등급) · [PRD LQ-07](PRD.md#첫-시험-범위) · [운영 CMS·계정 정본](OPERATOR-SECURITY-CANON.md) · [원천 자료 파이프라인](SOURCE-PIPELINE-CANON.md) · [운영자 안내서](OPERATOR-GUIDE.md) · [운영 인수인계서](OPERATIONS-HANDOVER.md) · [새 계정으로 옮기기](INFRASTRUCTURE-MIGRATION-CANON.md#새-계정으로-옮기기) · [작업 기록](evidence/cms-record.md)

CMS 인수 시험을 요청받으면 `npm run check:web`로 실행한다. 일회용 PostgreSQL과 로컬 Next.js 운영 빌드에서 역할별 작업, 거절 조건과 경계를 확인한다. 운영 CMS는 Cloudflare Worker에서 열리고 Neon DB와 비공개 R2 사진 저장소를 쓴다. 운영 주소에서 확인할 항목은 이전 절차의 로그인, 상태 점검, 권한과 게시 자료 대조다. [인수 시험 순서](#전-흐름-인수-시험) · [운영 이전 시 할 일](#운영-이전-시-할-일) · [운영 구성](OPERATIONS-HANDOVER.md#지금-상태)

## 기능 목록

| 기능 | 하는 역할 | 화면 · API | 자동 검사 |
| --- | --- | --- | --- |
| 운영 로그인(아이디·비밀번호, 12시간, 비밀번호가 없는 계정은 로그인 거절, 로그인이 끝난 뒤의 요청은 운영 로그인으로 보내고 같은 화면으로 돌아옴) | 모든 운영자 | `/admin/login` · `POST /api/admin/session`, `POST /api/admin/session/end` | [운영자 계정 시험](verification/check_operator_accounts.py), [역할별 검사](verification/check_operator_roles.py), [인수 시험](verification/check_cms_acceptance.py) |
| 최고관리자 `admin`과 비밀번호 | 적용 명령, 사용자(DB 소유자 연결) | `apply-migrations.mjs --apply`의 `ensure_admin_operator()`, `scripts/set-operator-password.mjs <아이디>`(숨김 입력 두 번, 해시만 저장)(다시 정할 때) | 운영자 계정 시험, 역할별 검사, 인수 시험 |
| 운영자 계정 만들기, 역할 부여·철회(055가 옮긴 예전 역할 `reward_admin`은 철회만) | 최고관리자 | `/admin/accounts` · `/api/admin/accounts`, `/api/admin/accounts/{id}/roles` | 운영자 계정 시험, 역할별 검사, 인수 시험 |
| 오늘 할 일과 운영 현황(한국 자정 기준) | 운영 역할 전체 | `/admin` | 역할별 검사 |
| 프로그램 등록 · 참가자 등록 | 게시자 · 최고관리자 | `/admin/programs` · `/api/admin/programs`, `/api/admin/programs/{id}/participants` | [프로그램 검사](verification/check_program_admin.py), 인수 시험 |
| 원천 파일 올리기(표준데이터 JSON, 광주시 공간정보 ZIP, 광주시 줄만 자른 정류장 CSV), 후보 승인·제외, 새 판본 비교, 빠진 공개 장소 표시(등록 코스 장소 포함), 후보·변경 100개씩 넘기기 | 장소 관리자 | `/admin/sources` · `/api/admin/sources`, `/api/admin/source-candidates/{id}`, `/admin/sources/candidates/{후보}` | [원천 자료 시험](verification/check_source_pipeline.py), [새 판본 시험](verification/check_source_editions.py), 인수 시험 |
| 장소 제보 검수, 장소 공개·수정·새 발급 중지, 판본 이력 | 장소 관리자 | `/admin/places` · `/api/place-submissions`, `/api/admin/places/{id}/availability`, `/admin/place-submissions`, `/admin/place-submissions/{제보}`, `GET /api/admin/place-submissions`, `POST /api/admin/place-submissions/{제보}/review` | [장소 검사](verification/check_place_api.py), [편집 시험](verification/check_cms_editing.py) |
| 공개 장소 이름 찾기·100곳씩 넘기기·전체 수, 먼저 들어온 제보부터 검수, 게시한 코스 50개씩 넘기기, 참가자가 고칠 장소 찾기·넘기기 | 장소 관리자 · 편집자·게시자 · 참가자 | `/admin/places?q=…&after=…`, `/admin/quests?after=…`, `/places/report?q=…&after=…` | [운영 목록 검사](verification/check_operator_lists.py), 인수 시험 |
| 코스 초안 만들기·고치기·폐기, 원천 후보로 초안, 출처, 저장 이력, 저장하지 못한 입력 | 편집자 | `/admin/quests` · `/api/admin/quest-drafts`, `/api/admin/source-candidates/draft`, `/api/admin/quest-drafts/{초안}`, `GET /api/admin/quest-drafts/{초안}/revisions` | [퀘스트 CMS 검사](verification/check_quest_cms.py), 편집 시험, 원천 자료 시험 |
| 운영 MCP로 저장한 초안의 구분(앱, 저장 시각, 연결과 승인한 편집자, 연결 중·끝남·끊김)과 게시 담당자만 하는 게시 | 편집자 · 게시자 | `/admin/quests`, `/admin/quests/{id}` · `/mcp/operator`의 `save_draft`, `/admin/connect`(연결 승인·목록·끊기), `GET /api/admin/ai-connections`, `DELETE /api/admin/ai-connections` | [운영 MCP 초안 검토 시험](verification/check_mcp_draft_review.py), [운영 MCP 시험](verification/check_mcp_operator.py), 역할별 검사 |
| 게시 전 확인 목록, 미리보기 해시로 게시, 코스 새 발급 중지·재개 | 게시자 | `/admin/quests/{id}` · `/api/admin/quest-drafts/{초안}/preview`, `/api/admin/quest-drafts/{초안}/publish`, `/api/admin/quest-courses/{id}/availability` | 편집 시험, 퀘스트 CMS 검사, 인수 시험 |
| 장소가 바뀐 코스를 같은 순서의 새 판본으로 다시 열기 | 게시자 | `/admin/places` · `/api/admin/quest-courses/{id}/edition` | [코스 새 판본 검사](verification/check_course_edition.py) |
| 사진 심사, 여러 장 한 번에 판정, 지난 판정 바꾸기, AI 앱·웹 AI 채팅 제출과 위치 미확인 수락 표시·걸러보기(`?from=ai`) | 사진 심사자 | `/admin/submissions` · `/api/admin/submissions/{id}/review`, `/admin/submissions/{제출}`, `/admin/submissions/decided` | [사진 심사 검사](verification/check_evidence_review.py), 인수 시험, [바뀐 기록 검사](verification/check_changed_records.py) |
| 현장 결과(건너뛴 장소)와 참가자 화면 오류 | 장소 관리자 | `/admin/outcomes`, `/admin/failures`, `GET /api/admin/place-outcomes` | [건너뛰기 검사](verification/check_skip_place.py), [화면 오류 검사](verification/check_failures.py) |
| 변경·접속 기록(읽기만) | 최고관리자 | `/admin/audit` · `GET /api/admin/audit` | 역할별 검사, 인수 시험 |
| 운영 스위치(새 발급 중지, 장소 제보 중지, 사진 자동 승인) | 최고관리자 | `/admin/settings` · `PATCH /api/admin/settings` | [운영 스위치 검사](verification/check_operations_settings.py), 인수 시험 |
| 보관 정리 실행 기록, 검사가 네 번 실패한 사진 다시 검사 | 최고관리자 · 사진 심사자 | `/admin/jobs` · `POST /api/admin/submissions/{id}/inspection` | [예약 작업 검사](verification/check_job_runs.py) |
| 새 판본에서 빠진 공개 장소의 영향 보기와 일괄 새 발급 중지 | 장소 관리자 | `/admin/sources/{판본}` · `POST /api/admin/places/availability-batch` | [일괄 중지 검사](verification/check_place_batches.py) |
| 장소 특징 확인, 규칙으로 코스 짜기 | 장소 관리자 · 편집자 | `/admin/places/{id}`, `/admin/quests/compose` · `/api/admin/places/{id}/features`, `/api/admin/sources/compose`, `POST /api/admin/sources/compose/draft` | [특징·조합기 검사](verification/check_features_composer.py) |
| 특징의 원천 파일과 확인 상태(자료만·위치 일치·두 자료 일치·현장 확인), 특징 미션, 규칙 미션 후보 | 장소 관리자 · 편집자 · 게시자 | `/admin/places/{id}`, `/admin/quests/{id}` · `/api/admin/quest-drafts/{id}/candidates` | [특징 미션 검사](verification/check_feature_missions.py), [규칙 후보 검사](verification/check_rule_candidates.py) |
| 현장 확인 할 일(질문과 촬영 단추 먼저, 원천 근거는 접힌 `근거 자료`), 사진으로 하는 현장 확인(맞음·다름·현장에 없음), 원천 차이, 047 메모 함수의 웹 실행 권한 회수 | 장소 관리자 | `/admin/places/checks`, `/admin/places/checks/{코스}`, `/admin/places/checks/differences` · `/api/admin/places/{id}/features/{featureId}`, `/api/admin/feature-checks/{id}/photo` | [현장 확인 검사](verification/check_feature_field_checks.py) |
| 새 판본이 바꾼 장소 특징(번호·원본 번호·이름·15m 넘는 위치·시설 목록)과 그 값을 쓰는 열린 코스, 고른 특징을 현장 확인 전으로 돌리기 | 장소 관리자(보기는 편집자도) | `/admin/sources/{판본}` · `POST /api/admin/sources/{판본}/rechecks` | [새 판본 시험](verification/check_source_editions.py) |
| 프로그램 초대 코드 | 최고관리자 · 참가자 | `/admin/programs`, `/account/join` · `/api/admin/programs/{id}/invites`, `DELETE /api/admin/programs/{id}/invites/{초대}` | [초대 코드 검사](verification/check_program_invites.py) |
| 회원 관리(참가자 계정 목록·찾기·정렬·50명씩, 상세의 참가 기록·제출 사진, 최고관리자의 이용 정지·해제와 기록, 대시보드의 새 회원·전체 회원) | 최고관리자 · 게시자 · 사진 심사자(정지는 최고관리자) | `/admin/members`, `/admin/members/{계정}` · `POST /api/admin/members/{계정}/suspension` | 역할별 검사 |
| AI 사용 기록(참가자 MCP·웹 채팅 도구 호출과 채팅 대화, 도구별·회원별, 미션 수락·사진 제출 호출, 90일 보관) | 최고관리자 | `/admin/ai-usage`, `/admin/ai-usage?member={계정}` | 없음 |
| 프로그램 운영 보고서와 CSV | 게시자 · 최고관리자 | `/admin/reports` · `GET /api/admin/reports/program` | [보고서 검사](verification/check_program_reports.py), 인수 시험 |
| 운영 점검(서버 설정 이름·형식, DB 판본, 웹·사진 검사기 연결 분리, 사진 검사 지연) | 최고관리자 | `/admin/system` | 인수 시험, 역할별 검사 |
| 건물 찾기, 구역 단계와 남은 일, 설정 저장·되돌리기, 참고 사진, 지도에 올리기·이전 발행으로 되돌리기 | 장소 관리자 | `/admin/buildings`, `/admin/buildings/item?key={건물}` · `GET /api/admin/buildings`, `GET /api/admin/buildings/summary`, `GET /api/admin/buildings/item`, `POST /api/admin/buildings/settings`, `POST /api/admin/buildings/restore`, `POST /api/admin/buildings/reference`, `POST /api/admin/buildings/publish`, `POST /api/admin/buildings/rollback`, `GET /api/admin/buildings/photo/{사진}`, `GET /api/admin/buildings/compare/{그림}` | [건물 편집기 검사](verification/check_buildings.py), 역할별 검사 |
| 아르고스 문구(티커, 말풍선과 로그) 저장·일괄 처리·승인·되돌리기·올리기·내려받기 | 최고관리자 | `/admin/argos-copy`, `/admin/argos-copy/talk` · `/api/admin/argos-copy`, `POST /api/admin/argos-copy/bulk`, `POST /api/admin/argos-copy/import`, `GET /api/admin/argos-copy/export`, `GET /api/admin/argos-copy/history`, `POST /api/admin/argos-copy/restore`, `POST /api/admin/argos-copy/publish` | [아르고스 문구 검사](verification/check_argos_copy.py), 역할별 검사 |
| 게임모드 코스(출발지, 코스, 새 장소, 웨이브) | 최고관리자 | `/admin/argos-course` · `/api/admin/argos-course` | [지도·코스 관리 검사](verification/check_map_courses.py), 역할별 검사 |
| 서울 관광코스 목록, 순서, 공개 기간 | 최고관리자 | `/admin/tours` · `/api/admin/tours` | [지도·코스 관리 검사](verification/check_map_courses.py), 역할별 검사 |
| 행사와 명소 넣기·고치기·숨기기 | 최고관리자 | `/admin/sights` · `/api/admin/sights` | [지도·코스 관리 검사](verification/check_map_courses.py), 역할별 검사 |
| 방문 통계(최근 7·30·90일 합계) | 최고관리자 | `/admin/visits` | [지도·코스 관리 검사](verification/check_map_courses.py), 역할별 검사 |
| 응답 헤더, 다른 출처 거절, DB 실행 역할 분리 | 서버 | 모든 운영 화면·API | [응답 검사](verification/check_operator_headers.py), [실행 역할 시험](verification/check_runtime_roles.py) |

## 전 흐름 인수 시험

[인수 시험](verification/check_cms_acceptance.py)은 새 운영팀이 일하는 순서대로 계정 6개(최고관리자, 장소 관리자, 편집자, 게시자, 사진 심사자, 참가자)를 만들어 화면과 API로만 진행한다. 각 단계에서 그 일을 하지 않는 역할의 요청이 403(API)이나 404(화면)로 거절되는지 함께 본다.

| 단계 | 하는 사람 | 확인하는 것 | 거절을 보는 계정 |
| --- | --- | --- | --- |
| 1. 최고관리자 `admin` | 사용자 → 최고관리자 | 웹 실행 역할은 비밀번호 명령 함수를 실행할 수 없다. DB 소유자가 비밀번호 명령으로 `admin`의 첫 비밀번호를 정하고, 로그인하면 `계정·권한`이 열린다. | 웹 실행 역할 |
| 2. 운영자 계정 | 최고관리자 | 역할마다 운영자 계정을 사유와 함께 만들고, 각자 첫 비밀번호를 넣고 그 비밀번호로 로그인한다. 장소 관리자가 다시 로그인하면 비밀번호를 틀린 시도는 401로 기록되고, 맞는 비밀번호는 바로 운영 화면을 연다. | 나머지 5명의 역할 변경 |
| 3. 원천 자료·후보 승인 | 장소 관리자 | 표준 공원·도서관 파일을 올리면 판본의 SHA-256이 파일과 같다. 후보 화면에 원래 행이 나오고, 현장 확인으로 두 곳을 승인해 공개한다. | 최고관리자·편집자·게시자·심사자·참가자의 업로드, 장소 관리자가 아닌 운영자의 승인 |
| 4. 장소·코스 목록 | 장소 관리자 · 게시자 | 승인한 장소를 이름으로 찾는다. 같은 이름 글자를 가진 장소 150곳이 100곳과 50곳으로 나뉘어 이름순으로 빠짐없이 나오고 쪽마다 `1–100번째`·`101–150번째`, 제목에 전체 수가 나온다. 새 발급을 멈춘 장소가 표시되고 `%`·`_`는 글자 그대로 찾는다. 제보 51건은 먼저 들어온 50건이 전체 건수와 함께 나온다. 게시자가 연 코스 화면에서 시험용 코스 60개를 더한 게시 코스 전체가 최근 판본부터 50개씩 빠짐없이 나오고 편집 중인 초안 수가 제목에 나온다. | 다른 역할의 장소 화면 404는 역할별 검사가 본다 |
| 5. 프로그램·코스 초안·게시 전 확인 | 게시자 · 편집자 · 장소 관리자 | 게시자가 이름으로 프로그램을 등록한다. 편집자가 승인한 후보 두 곳으로 초안을 만들면 출처가 `rule`이다. 장소 관리자가 둘째 장소의 새 발급을 멈추면 초안 화면이 `보완할 것 1개`와 그 이유를, 미리보기가 409 `COURSE_INPUT_REJECTED`와 미션 2를 돌려준다. 다시 열면 `게시 준비 완료`다. | 프로그램은 게시자 외 4명, 초안 만들기는 편집자 외 4명, 초안 고치기는 게시자 |
| 6. 게시·참가자·중지 | 게시자 · 최고관리자 | 미리보기 해시로 게시한다. 참가자 등록 전에는 코스가 404이고 등록 뒤 첫 미션이 미리보기 문구로 나온다. 코스 새 발급을 멈추면 앞서 본 제안의 수락이 409 `OFFER_CHANGED`, 새 제안이 없음(`no_candidate`)이고, 다시 열면 제안이 돌아온다. | 게시는 게시자 외 4명, 참가자 등록은 최고관리자 외 4명, 중지·재개는 게시자 외 4명 |
| 7. 사진 심사 | 참가자 · 사진 심사자 | 위치 없이 낸 사진이 파일 검사 뒤 심사 목록에 오른다. 승인하면 참가자의 미션이 승인과 그 사유로 바뀐다. | 심사자 외 운영자 4명과 참가자의 판정 요청과 사진 화면 |
| 8. 운영 보고서 | 게시자 | 그 프로그램의 오늘 보고서가 등록 참가자 1명, 받은 미션 1, 승인 1이고 참가자의 계정 ID와 닉네임이 없다. CSV에 프로그램 이름이 있고 닉네임이 없다. 보고서 화면에 `CSV 내려받기`가 나온다. | 장소 관리자·편집자·심사자·참가자 |
| 9. 변경·접속 기록 | 최고관리자 | 위 단계의 계정 만들기, 권한 부여, 후보 승인, 장소 중지, 코스 게시, 코스 중지, 사진 판정, 운영 화면 열기, 로그인 실패가 각 종류와 담당자 필터로 나온다. | 최고관리자 외 5명의 기록 API와 화면 |
| 10. 운영 스위치 | 최고관리자 | 새 발급 중지를 사유와 함께 저장하면 다음 미션 수락이 409 `ISSUANCE_PAUSED`이고 이미 승인된 미션은 그대로 보인다. 설정 화면에 사유가 남고, 다시 켜면 같은 요청 키로 수락이 201이다. | 최고관리자 외 5명 |
| 11. 운영 점검 | 최고관리자 | 서버 설정 10항목이 나오고 시험 환경에서 없는 사진 검사 DB 연결, 있는 로컬 시험 설정이 `확인 필요`다. 제안 서명 키, OIDC 비밀, 웹 DB 주소의 값이 화면에 없다. 웹 실행 역할에 다른 역할 멤버십을 붙이면 `웹 DB 연결`이 `확인 필요`로 바뀌고 떼면 `정상`으로 돌아온다. | 최고관리자 외 5명의 화면 |

끝나면 이 시험이 만든 운영자 계정의 역할을 지워, 뒤따르는 시험이 최고관리자를 `admin` 하나로 본다. 2026-12-06 일회용 DB에서 이 시험만 실행했을 때 11단계가 2.2초에 통과했다.

## 알려진 한계

- 실제 휴대폰 브라우저로는 아직 확인하지 않았다. 캡처와 자동 검사는 Playwright Chromium의 390px·1280px 화면이다.
- 운영자는 2026-12-06부터 OpenID Connect로 로그인하지 않는다. 운영자 비밀번호는 비밀번호 명령으로만 정한다. 운영 `admin`의 비밀번호는 정해져 있다([2026-12-07 기록](records/PAUSE-TODO-PLAN-20261207.md)).
- 운영 첫 시험은 운영팀 하나를 전제로 한다. 역할은 프로그램과 관계없이 서비스 전체에 적용된다. 여러 조직에 운영 역할을 주려면 프로그램별 운영 범위를 먼저 만든다.
- 운영 MCP(`/mcp/operator`)는 워커의 `LOCATIONQUEST_MCP` 비밀값으로 켠다. 2026-12-07 당시 Vercel 운영 주소에서 보호 리소스 문서(`/.well-known/oauth-protected-resource/mcp/operator`)가 200이었다. 실제 Claude·ChatGPT 앱으로 운영 MCP에 연결해 초안을 저장한 기록은 작업 기록에 없다. 일회용 앱의 `save_draft`로 저장한 초안이 CMS에 구분되어 나오고 게시되지 않는 것은 [운영 MCP 초안 검토 시험](verification/check_mcp_draft_review.py)이 본다. [워커 비밀값](INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커) · [운영 MCP 초안 계약](OPERATOR-SECURITY-CANON.md#운영-mcp-초안-계약)
- 저장하지 못한 편집 입력은 `로그아웃` 단추를 누르면 그 탭에서 지워진다. 화면 스크립트가 오기 전에 누르거나 다른 탭에서 로그아웃하면 남고, 다시 로그인해 편집 화면을 열 때 지워진다. 어느 경우든 다른 계정이 복원할 수는 없다.
- 운영자 본인이 비밀번호를 바꾸는 화면은 없다. DB 소유자가 비밀번호 명령(`scripts/set-operator-password.mjs <아이디>`)으로 정하고, 정하면 그 계정의 운영 로그인이 모두 닫힌다. PRD에 운영자 비밀번호 변경 요구가 없어 만들지 않았다.
- 원천 새 판본 비교는 CMS에 올리는 여덟 자료에서만 한다. 다리 아래 하천의 나머지 두 자료(광주시 하천 15120865, OpenStreetMap 물)와 정류장 위치를 맞춘 광주시 정류장(15120724)의 새 판은 올리는 자료가 아니어서, 바뀌면 [다리 아래 하천](src/features/manage-sources/build_bridge_streams.py)을 다시 실행해 새 마이그레이션으로 표를 고친다. [원천 자료 파이프라인](SOURCE-PIPELINE-CANON.md#장소-특징과-행동-양식)
- 운영 워커는 웹·사진 검사에 별도 Neon 실행 역할을 쓴다. 운영 DB에서 SQL 바인딩 값이 로그에 남지 않는지는 검사를 요청받았을 때 확인한다. [DB 연결과 운영 출시](OPERATOR-SECURITY-CANON.md#db-연결과-운영-출시)

## 운영 이전 시 할 일

새 운영 계정으로 옮길 때는 인프라 정본의 Neon 역할·스키마·행 이전과 DB 확인 단계를 쓴다. 웹 배포와 지도·사진 저장은 현행 워커·R2 설정을 따른다. 자치구 소식은 GitHub Actions에서 관리하며 수집 상태는 비공개 R2에 둔다. 운영 사진 복원 범위는 인수인계서를 확인한다. [DB 이전](INFRASTRUCTURE-MIGRATION-CANON.md#새-계정으로-옮기기) · [워커 설정](INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커) · [사진 백업과 복원](OPERATIONS-HANDOVER.md#백업과-복원)

1. 인수 시험을 요청받았으면 이전 전에 기준 폴더에서 `npm run check:web`을 돌려 배포할 판본을 확인한다.
2. 새 워커에서 `DATABASE_URL`은 `lq_web_cf`의 연결로, `LOCATIONQUEST_EVIDENCE_DATABASE_URL`은 `lq_inspector_cf`의 연결로 설정한다. 운영 명령의 Neon 소유자 직접 연결은 Vercel의 Neon 통합에서 받는다. 2026-12-06 전에 봉인한 인증 앱 기록을 열 때는 당시의 `LOCATIONQUEST_OPERATOR_KEY`가 필요하다. 아이디·비밀번호 로그인은 그 옛 키 없이 동작한다. [준비물](OPERATIONS-HANDOVER.md#준비물) · [워커 비밀값](INFRASTRUCTURE-MIGRATION-CANON.md#클라우드플레어-워커)
3. 행을 옮긴 새 DB에는 운영자 계정과 역할, 비밀번호 해시가 그대로 있다. 비밀번호 명령을 다시 실행하지 않아도 된다. 빈 DB로 새로 시작할 때만 [처음 준비하는 순서](OPERATOR-GUIDE.md#처음-준비하는-순서)를 따른다. 운영 DB에는 최고관리자 `admin`(비밀번호 정함)과 055가 코스 등록 계정에서 옮긴 `op-e0ec472a`(비밀번호 없음)가 있다. `op-` 계정은 [옮겨 온 계정](OPERATOR-SECURITY-CANON.md#옮겨-온-계정)대로 둔다.
4. 새 DB의 마이그레이션 판본과 실행 권한을 확인한 뒤 소유자 연결에서 아래를 조회한다. `version`은 저장소의 마지막 마이그레이션 번호 이상, 나머지 열은 `t`, `super_admins`는 1 이상이어야 한다. [운영 DB 변경](OPERATIONS-HANDOVER.md#운영-db-변경)

   ```sql
   SELECT (SELECT max(version) FROM schema_migrations) AS version,
     to_regclass('source_snapshots') IS NOT NULL AS sources,
     to_regclass('operations_settings') IS NOT NULL AS switches,
     to_regclass('quest_course_draft_revisions') IS NOT NULL AS revisions,
     to_regprocedure('list_operator_audit(uuid,text,uuid,text,timestamptz,timestamptz,timestamptz,text,integer)') IS NOT NULL AS audit,
     NOT has_function_privilege('lq_web_cf', 'set_operator_password(text,text,text)', 'EXECUTE')
       AND NOT has_function_privilege('lq_web_cf', 'remove_operator_authenticator(text,text)', 'EXECUTE') AS owner_only,
     NOT has_table_privilege('lq_web_cf', 'operator_role_audit', 'INSERT') AS audit_locked,
     NOT has_function_privilege('lq_web_cf', 'check_place_feature(uuid,uuid,integer,text)', 'EXECUTE') AS memo_check_off,
     (SELECT count(*) FROM account_roles WHERE role = 'super_admin') AS super_admins,
     (SELECT has_password FROM operator_accounts WHERE username = 'admin') AS admin_password;
   ```

5. 새 워커를 배포한 뒤 `/api/health`의 네 값이 모두 `true`인지 확인한다. 최고관리자는 새 주소의 `/admin`에 로그인해 `설정`의 스위치가 이전 전 설정과 같은지, `변경·접속 기록`에 기존 권한 변경이 남아 있는지 본다. 주소가 바뀌면 운영자마다 `/admin/login`에서 다시 로그인한다. [배포와 되돌리기](OPERATIONS-HANDOVER.md#배포와-되돌리기)
6. 최고관리자가 메뉴 `운영 점검`을 연다. SNS 로그인을 쓰지 않으면 그 줄만 `참고`이고 나머지가 모두 `정상`이어야 한다. `확인 필요`가 있으면 그 줄의 `할 일`대로 고치고 다시 배포한다. [운영 점검](OPERATOR-GUIDE.md#17-운영-점검)
7. 자치구 워크플로의 R2 접근과 번역 단계의 `GEMINI_API_KEY` 설정을 확인한다. 최근 게시 실행과 공개 감시 기록을 보고, `/seoul-events/health.json`과 `/seoul-events/map.json`, CMS `/admin/sources`의 `서울 자치구 소식`을 확인한다. [자치구 비밀값과 저장소](INFRASTRUCTURE-MIGRATION-CANON.md#현재-운영-후보) · [일일 수집·게시](.github/workflows/seoul-districts-daily.yml) · [공개 감시](.github/workflows/seoul-districts-watch.yml)
