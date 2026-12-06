# LocationQuest 운영 인수인계서

[PRD](PRD.md) · [운영자 안내서](OPERATOR-GUIDE.md) · [CMS 납품 점검표](DELIVERY-CHECKLIST-CMS.md) · [운영 CMS·계정 정본](OPERATOR-SECURITY-CANON.md) · [인프라·마이그레이션 정본](INFRASTRUCTURE-MIGRATION-CANON.md)

운영 화면은 게임 주소 뒤에 `/admin`을 붙여 연다(지금 운영 주소는 `https://locationquest-self.vercel.app/admin`). 지금 운영 DB에는 운영자 계정이 없으므로, 운영 담당은 먼저 [첫 최고관리자 준비](#첫-최고관리자-준비)를 마친 뒤 아래의 매일 할 일과 사고 대응을 맡는다.

## 지금 상태

- 2026-12-06 운영 DB를 Vercel이 관리하는 Neon으로 옮겼다. 조정자가 전한 바로는 코스 17개와 장소를 등록 전용 익명 계정 하나로 다시 등록했고, 그 계정만 장소 관리자·퀘스트 게시자 역할을 가진다. 최고관리자와 다른 운영자는 없다.
- 이 문서의 화면은 맥미니의 일회용 PostgreSQL과 로컬 운영 빌드에서 확인했다. 운영 주소에서는 운영자 계정이 없어 운영 화면 안쪽을 연 적이 없다. 2026-12-06 운영 주소가 공개로 바뀐 뒤 로그인 없이 `/admin`을 열면 200과 `운영 관리 · 운영 계정으로 로그인`만 나왔고, `/api/health`는 `{"database":true,"storage":true,"schema":true,"photos":true}`였다. 배포마다 바뀌는 주소와 미리보기는 Vercel 로그인으로 막혀 있다(조정자 기록).
- 각 화면의 확인 근거는 두 가지다. [운영자 안내서](OPERATOR-GUIDE.md)의 캡처(2026-12-05·06, 휴대폰 390px·데스크톱 1280px)와, 배포마다 `npm run check:web`이 실행하는 [인수 시험](verification/check_cms_acceptance.py)·기능별 검사다.

## 매일 할 일

| 순서 | 누가 | 화면 | 할 일 | 확인 근거 |
| --- | --- | --- | --- | --- |
| 1. 오늘 할 일 | 운영자 모두 | `/admin` 첫 화면 | 받은 역할에서 기다리는 일과 건수를 본다. 항목을 누르면 그 일을 하는 화면이 열린다. 아래 `운영 현황`에서 오늘과 최근 7일의 발급·접수·승인·완주 수를 본다. [오늘 할 일](OPERATOR-GUIDE.md#오늘-할-일) | 안내서 캡처 03·19·24·25, [역할별 검사](verification/check_operator_roles.py) |
| 2. 사진 심사 | 사진 심사자 | `/admin/submissions` | 서버가 승인하지 못한 사진(위치 없음, 촬영 지점 15m 밖, 같은 파일 등)을 승인·재촬영 요청·실패로 판정하고 참가자에게 보일 사유를 적는다. 같은 판정은 여러 장을 골라 한 번에 내린다. [사진 심사](OPERATOR-GUIDE.md#7-사진-심사) | 안내서 캡처 16~18, 인수 시험 7단계 |
| 3. 운영 점검 | 최고관리자 | `/admin/system` | 맨 위 `확인 필요` 수를 본다. SNS 로그인을 쓰지 않으면 그 줄만 `참고`이고 나머지는 `정상`이어야 한다. `확인 필요` 줄은 그 `할 일`대로 고친다. `사진 검사 대기`가 `확인 필요`이면 `예약 작업`(`/admin/jobs`)의 마지막 완료 시각도 본다. [운영 점검](OPERATOR-GUIDE.md#17-운영-점검) · [예약 작업](OPERATOR-GUIDE.md#11-예약-작업과-사진-다시-검사) | 안내서 캡처 34, 인수 시험 11단계 |

## 사고 대응

멈춤은 새 미션 발급을 막는다. 이미 받은 미션은 마감까지 사진을 낼 수 있고, 장소를 멈출 때 진행 중 미션 취소를 고른 경우만 함께 멈춘다. 장소·코스의 멈춤과 재개는 최고관리자의 `기록`(`/admin/audit`)에, 운영 스위치 변경은 `/admin/settings`의 `최근 변경`에 사유·시각·담당자가 남는다.

| 상황 | 누가 | 화면과 버튼 | 되돌리기 | 확인 근거 |
| --- | --- | --- | --- | --- |
| 서비스 전체의 새 발급을 멈춘다 | 최고관리자 | `/admin/settings`에서 `새 미션 발급 중지`를 고르고 `변경 사유`를 적어 `운영 스위치 저장`. 참가자에게는 `지금은 새 미션을 받을 수 없습니다. 잠시 뒤 다시 누르세요.`가 나온다. [운영 스위치](OPERATOR-GUIDE.md#9-운영-스위치) | 같은 화면에서 끄고 저장 | 안내서 캡처 50·51, 인수 시험 10단계(멈춘 동안 수락 409, 다시 켠 뒤 같은 요청 201) |
| 장소 여러 곳을 한 번에 멈춘다 | 장소 관리자 | 원천 자료 새 판본 화면 `/admin/sources/{판본}`의 `공개 장소에 미치는 영향`에서 장소를 고르고 `중지 사유`를 적어 `고른 장소 새 발급 중지`. 한 번에 50곳까지다. 받은 미션까지 멈추려면 `진행 중 미션도 취소`를 고른다. [새 판본에서 빠진 장소 멈추기](OPERATOR-GUIDE.md#12-새-판본에서-빠진-장소-멈추기) | 장소 화면 `/admin/places/{장소}`의 `새 발급 재개` | 안내서 캡처 53·54, [일괄 중지 검사](verification/check_place_batches.py) |
| 장소 한 곳을 멈춘다 | 장소 관리자 | `/admin/places`에서 장소를 찾아 열고 `새 발급 일시 중지`를 펼쳐 `변경 사유`를 적고 누른다. 받은 미션까지 멈추려면 `진행 중인 미션도 중지하고 참가자에게 사유 표시`를 고른다. [장소 찾기](OPERATOR-GUIDE.md#장소-찾기) | 같은 자리의 `새 발급 재개` | 인수 시험 5단계(같은 요청으로 멈추고 다시 연다) |
| 코스 하나의 새 발급을 멈춘다 | 퀘스트 게시자 | `/admin/quests`의 `게시한 코스`에서 그 코스의 `새 발급 중지`를 펼치고 `변경 사유`를 적어 `새 발급 중지`. [새 발급 중지](OPERATOR-GUIDE.md#6-미리보기-게시-새-발급-중지) | 같은 자리의 `새 발급 재개` | 안내서 캡처 15, 인수 시험 6단계 |
| 사진 자동 승인을 끈다 | 최고관리자 | `/admin/settings`에서 `사진 자동 승인`을 끄고 사유를 적어 `운영 스위치 저장`. 촬영 지점 15m 안에서 찍은 사진도 사진 심사 목록으로 온다. | 다시 켜면 다음 검사 때 기다리던 사진을 같은 기준으로 승인한다 | [운영 스위치 검사](verification/check_operations_settings.py) |

## 백업과 복원

명령은 저장소 폴더에서 실행한다. 백업 파일과 폴더는 저장소 밖에 두고 소유자만 읽게 한다. DB 백업에는 닉네임과 비밀번호 해시가 들어 있고, 30일 안에 지운다. 규칙과 주의는 [로컬 사진 백업과 복원](INFRASTRUCTURE-MIGRATION-CANON.md#로컬-사진-백업과-복원)에 있다.

| 할 일 | 명령 | 2026-12-06 확인한 결과 |
| --- | --- | --- |
| DB 백업 | 운영: `vercel env run -e production -- python3 scripts/backup-database.py <파일.dump>`. 로컬: `DATABASE_URL=<DB 소유자의 직접 연결> python3 scripts/backup-database.py <파일.dump>` | 등록 코스 17개를 넣은 로컬 일회용 DB에서 `테이블 61개의 행 2245개와 제약·인덱스·함수 598개가 원본과 같습니다. 백업 506,983바이트, 1.2초.` 백업을 일회용 PostgreSQL에 복원해 대조한 값이다. |
| 백업 다시 확인 | `python3 scripts/backup-database.py <파일.dump>` (`DATABASE_URL` 없이) | 같은 파일을 다시 복원해 같은 결과, 1.0초. |
| 사진 백업 | 운영: `vercel env run -e production -- node scripts/copy-evidence.mjs save <백업 폴더의 절대 경로>`. 로컬: `DATABASE_URL=<DB 소유자의 직접 연결> LOCATIONQUEST_LOCAL_FILES=<사진 폴더> node scripts/copy-evidence.mjs save <백업 폴더의 절대 경로>` | 참가자 사진과 현장 확인 사진(`place_feature_checks`)의 원본·미리보기를 함께 센다. 로컬(토큰 대신 `LOCATIONQUEST_LOCAL_FILES`)에서 사진이 없는 DB로 `{"copied":0,"kept":0,"missing":0,"changed":0}`. 사진이 있는 경우는 아래 연습과 [사진 복원 시험](verification/check_evidence_snapshot.py)이 본다. |
| 사진 되돌리기 | 같은 변수로 `node scripts/copy-evidence.mjs restore <백업 폴더의 절대 경로>` | 위와 같은 실행에서 같은 결과. |
| 복원한 로컬 사진 폴더 대조 | `DATABASE_URL=… LOCATIONQUEST_LOCAL_FILES=<절대 경로> node scripts/check-evidence-integrity.mjs` | `"examined":0`, `"fieldChecks":0`, `"issues":[]`. 현장 확인 사진도 검사하고 `fieldChecks`에 센다. 200건씩 검사하고 다음은 출력의 `nextAfter`를 `--after`로 넘긴다. |
| 새 DB로 복원 | 새 DB에 실행 역할 두 개를 만들고 `DATABASE_URL=<새 DB 소유자의 직접 연결> npm run db:migrate -- 0` 뒤 `DATABASE_URL=<같은 연결> python3 scripts/backup-database.py --into <파일.dump>`. 순서는 [새 계정으로 옮기기](INFRASTRUCTURE-MIGRATION-CANON.md#새-계정으로-옮기기)의 2·3·8~10이다. | 같은 날 `check-web.py` 웹 시험의 [계정 이전 연습](verification/check_account_move.py)이 같은 명령으로 빈 새 DB와 새 사진 폴더에 옮겨 행·제약·인덱스·함수, 실행 역할 권한, 드리즐 기록, 사진 109개의 해시가 같았다. 쓰기를 멈춘 시간 1.8초. |

운영 DB에서는 백업을 실행한 적이 없다. 2026-12-06 server가 두 명령을 [소유자 연결 규칙](scripts/owner-connection.mjs)에 맞췄다. `vercel env run -e production`으로 부르면 production 변수의 `LQ_NEON_DATABASE_URL_UNPOOLED`(소유자 직접 연결)를 쓰고, 웹 실행 역할의 풀 연결인 `DATABASE_URL`은 쓰지 않으며 주소를 출력하지 않는다. [백업 검사](verification/check_backup.py)가 풀 연결 `DATABASE_URL`과 함께 그 변수를 일회용 DB로 주어 그 DB를 백업하는 것을 본다. 운영 실행은 조정자가 한다.

## 운영 DB 변경

운영 DB 변경은 DB 소유자 권한이 있는 사람이 [운영 DB 마이그레이션](INFRASTRUCTURE-MIGRATION-CANON.md#운영-db-마이그레이션)과 [운영 DB 변경 적용](.agents/skills/apply-locationquest-migration/SKILL.md)을 따른다. 지금은 [릴리스 스크립트](.agents/team/release.sh)가 main에 병합하기 전에 Vercel CLI가 로그인된 맥에서 아래 `--apply`를 실행하고, 성공해야 병합·배포한다([배포에서 자동 실행](INFRASTRUCTURE-MIGRATION-CANON.md#배포에서-자동-실행)). 2026-12-06 cms 변경(053)도 이 경로로 적용됐다(릴리스 출력 `production database 52 -> 53`, `production database at 53`). 사람이 직접 실행할 때의 명령은 아래 모양이다.

```sh
vercel env run -e production -- node scripts/apply-migrations.mjs --check lq_web lq_inspector            # 바꾸지 않고 판본·실행 권한을 읽는다
vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web lq_inspector <지금 판본>  # 남은 마이그레이션과 실행 권한을 적용한다
```

- `--apply`는 지금 판본이 적은 값과 다르면 아무것도 바꾸지 않는다. 판본은 `--check`의 출력에서 읽는다.
- 새 DB 변경은 `npm run db:new -- <이름>`으로 만들고, 지금 배포된 코드와 함께 돌아가는 순방향 변경만 넣는다. [새 마이그레이션 작성](INFRASTRUCTURE-MIGRATION-CANON.md#새-마이그레이션-작성)

## 첫 최고관리자 준비

최고관리자 계정은 아이디 `admin`으로 이미 있다. 운영 DB 변경을 적용하는 명령(`apply-migrations.mjs --apply`)이 055를 적용한 뒤 비밀번호 없이 넣었고(출력 `최고관리자 admin을 비밀번호 없이 만들었습니다`), 비밀번호는 사용자가 정한다. 운영자 계정은 참가자 계정과 따로 있어서 게임에서 가입하지 않는다.

1. **비밀번호(사용자).** Vercel CLI가 로그인된 본인 맥의 저장소 폴더에서 아래 명령을 실행한다. 화면에 보이지 않는 입력으로 비밀번호(8~100자)를 두 번 묻는다. 비밀번호는 인수·화면·셸 기록에 남지 않고, DB에는 해시만 저장된다.

   ```sh
   vercel env run -e production -- node scripts/set-operator-password.mjs admin
   ```

   성공하면 `admin 비밀번호를 저장했습니다. 열려 있던 운영 로그인 0개를 닫았습니다. 연결: LQ_NEON_DATABASE_URL_UNPOOLED`가 나온다. 두 번 넣은 값이 다르거나 8자보다 짧으면 바꾸지 않고 끝난다.
2. **첫 로그인(사용자).** 바로 `https://locationquest-self.vercel.app/admin/login`에서 `admin`과 그 비밀번호를 넣고, 나오는 QR 코드를 휴대폰 인증 앱으로 찍어 6자리를 넣는다. 비밀번호를 정한 뒤 첫 로그인 전에는 비밀번호를 아는 사람이 먼저 인증 앱을 등록할 수 있으므로 바로 로그인한다. [로그인과 추가 인증](OPERATOR-GUIDE.md#1-로그인과-추가-인증)
3. **다른 담당자(최고관리자).** `계정·권한`의 `운영자 계정 만들기`에서 아이디·역할·사유를 넣고, 담당자 본인이 그 자리에서 첫 비밀번호를 두 번 넣는다. 담당자는 `/admin/login`에서 첫 로그인할 때 인증 앱을 등록한다. [운영자 계정과 역할](OPERATOR-GUIDE.md#2-운영자-계정과-역할)
4. 최고관리자가 `운영 점검`을 열어 `확인 필요`가 없는지 본다.

비밀번호를 잊은 운영자는 1의 명령에 그 아이디를 넣어 다시 정한다(`admin` 대신 아이디). 다시 정하면 그 계정의 운영 로그인이 모두 닫힌다. 일회용 DB에서 이 순서(비밀번호 명령 → 로그인 → 인증 앱 등록 → 로그아웃 → 다시 로그인, 틀린 비밀번호 10번 뒤 거절)를 배포마다 확인한다([운영자 계정 시험](verification/check_operator_accounts.py)). 운영 DB에서는 아직 실행하지 않았다.

## 새 계정으로 옮기기

납품 때 새 Vercel·Neon 계정으로 옮기는 순서는 [새 계정으로 옮기기](INFRASTRUCTURE-MIGRATION-CANON.md#새-계정으로-옮기기)를 따른다. CMS 때문에 따로 챙길 일(인증 앱 봉인 키 `LOCATIONQUEST_OPERATOR_KEY`는 옛 값 그대로, 행을 옮긴 DB의 운영자 계정은 그대로, 옮긴 뒤 운영 점검)은 [운영 이전 시 할 일](DELIVERY-CHECKLIST-CMS.md#운영-이전-시-할-일)에 있다.

## 외부 서비스

| 구분 | 서비스 |
| --- | --- |
| 계정이 있는 서비스 | Vercel(웹·매시 예약 작업·사진 저장소 Blob) · Neon(PostgreSQL, Vercel 통합) · GitHub(코드 저장소) |
| 원천 자료를 받는 곳 | 공공데이터포털 · V-World(국토교통부 공간정보) |
| 등록했을 때만 | SNS 로그인 공급자(Google 또는 카카오) · 직접 산 도메인의 등록 기관 |
