# LocationQuest Operator Guide

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../OPERATOR-GUIDE.md)

[Guide](CANONICAL.en.md#document-tiers) · [PRD LQ-07](PRD.en.md#first-trial-scope) · [Operator CMS and Accounts Canonical Spec](OPERATOR-SECURITY-CANON.en.md) · [Source Data Pipeline](SOURCE-PIPELINE-CANON.en.md)

Open `/admin/login` in a browser and sign in with your operator ID and password. On desktop, use the menu on the left. On mobile, select `메뉴 열기` (Open Menu) at the top left. It shows the Work, Content, and Operations items available to your role. [Operator sign-in](https://locationquest.rainmaker8492.workers.dev/admin/login)

Public courses and participant photo submissions have been paused since December 12, 2026. Use a full-game test server to follow the process from joining a course to reviewing a photo. [Service direction](../PRD.md#서비스-방향)

## Roles and Responsibilities

| Role | Available Menus | Responsibilities |
| --- | --- | --- |
| Super Admin | Accounts and permissions, member management, AI usage records, visit statistics, programs and participants, Seoul sightseeing courses, events and places, game mode course, Argos copy, reports, scheduled jobs, change and access records, settings, operational checks | Create operator accounts and grant or revoke operator roles. Register participants for programs and create invite codes. During incidents, suspend new issuance, place submissions, and automatic photo approval. Review change and access records. Check for failures in retention cleanup. Check the server configuration and database connection after deployment. |
| Place Manager | Submission review, field verification, places, buildings, source data and versions, source data differences, field results, field errors | Upload public data files and approve or exclude place candidates. Suspend new issuance for published places missing from a new version. Verify place features on site. Review place submissions and publish or suspend places. |
| Quest Editor | Source data and versions, course and quest drafts, AI connection | Create, edit, and discard course drafts using published places. Build courses from rules and save them as drafts. Add rule-based mission candidates for selected places to a draft. |
| Quest Publisher | Course and quest drafts, programs and participants, member management, reports, AI connection | Preview and publish drafts. Suspend and resume new issuance for courses. Register programs. View operational reports. |
| Photo Reviewer | Photo review, member management, scheduled jobs | Approve submitted photos, request retakes, or mark photos as failed. Give a reason when changing a previous decision. Resubmit photos for inspection after four failed inspection attempts. |

Super admins must also assign themselves the relevant roles to work with places, courses, or photos. One person can hold multiple roles. If you open a screen URL directly without the required role, the site displays `운영 화면을 열 수 없습니다` (Cannot open the admin screen).

## Initial Setup

The super admin account already exists with the ID `admin`. The database migration command created it without a password. Operator accounts are separate from participant accounts, so skip `참가하기` (Join) and nickname registration in the game. You only need an ID and password to log in.

1. **First password (user).** In the repository folder, run the [password command](../scripts/set-operator-password.mjs) with the ID `admin` and type a password (8~100 characters) twice (see below for how to run it). Then log in at `https://locationquest.rainmaker8492.workers.dev/admin/login` with `admin` and that password.
2. **Assign your roles (super admin).** In `계정·권한` (Accounts and permissions), assign your account the roles you will take on (for example, Photo Reviewer or Quest Publisher) and enter a reason. The Super Admin role alone does not grant access to the place, course, or photo screens.
3. **Set up other operators (super admin).** In `계정·권한` (Accounts and permissions), open `운영자 계정 만들기` (Create operator account) and enter the ID, role, and reason. Have the operator enter their initial password twice on the spot. The operator logs in with that ID and password ([2. Operator Accounts and Roles](#2-operator-accounts-and-roles)). Assign the Super Admin role to at least two people. This lets someone change accounts and permissions when one person is away.
4. The publisher registers a program → the place manager uploads source data and publishes places → the editor creates a course draft → the publisher previews and publishes it → the photo reviewer reviews submitted photos.

If you forget a password or need to reset it, run `vercel env run -e production -- node scripts/set-operator-password.mjs <아이디>` from the repository directory on a Mac where the Vercel CLI is signed in. The command prompts for the password twice without displaying it and stores only the hash in the database. Resetting the password ends all admin sessions for that account. On 2026-12-06, we ran steps 1~3 in this order using a disposable database and the local app (phone 390px · desktop 1280px). [Demo Flow](DEMO-SCRIPT.en.md)

## 1. Login

The steps are the same for every role.

1. At `/admin/login`, enter your `아이디` (ID) and `비밀번호` (Password), then click `로그인` (Log in). The dashboard or the screen you were trying to open appears immediately.
2. An account without a password cannot log in. Log in after the DB owner sets one with the password command.
3. When you finish, click `로그아웃` (Log out) under `접속 계정` (Signed-in account) at the bottom of the sidebar (the drawer on phones).

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Admin login with fields for the operator ID and password](../evidence/operator-guide/01-login-phone.jpg) | ![Admin login with fields for the operator ID and password](../evidence/operator-guide/01-login-desktop.jpg) |
| ![Dashboard after login](../evidence/operator-guide/03-home-super-phone.jpg) | ![Sidebar and dashboard after login](../evidence/operator-guide/03-home-super-desktop.jpg) |
| ![Menu drawer on a phone](../evidence/operator-guide/05-menu-phone.jpg) | On wide screens, the menu is always visible on the left |

- If the ID or password is wrong, the site displays `아이디나 비밀번호가 맞지 않습니다.` (The ID or password is incorrect.). From a browser used for the first time, one ID gets 4 attempts in 5 minutes. Beyond that, the site rejects even the correct password and displays `로그인 시도가 많아 5분 동안 막았습니다. 5분 뒤 다시 시도하거나 전에 로그인한 브라우저를 쓰세요.` (Too many login attempts. Blocked for 5 minutes. Try again in 5 minutes or use a browser you have logged in with before.). Attempts by other people count too. A browser that has logged in with that ID before is counted separately and can still log in.
- A login session lasts 12 hours. If you open a screen again after that, the site takes you to the admin login. If you click `끊기` (Disconnect) for the AI connection or `CSV 내려받기` (Download CSV), submit a photo decision, or suspend or reinstate a user from a screen still open after the session expires, the site takes you to the admin login and returns you to that screen after you log in.
- The super admin dashboard displays `처리방침과 위치 약관이 닫혀 있어 참가자에게 위치 이용 동의를 묻지 않습니다.` (The privacy policy and location terms are disabled, so participants are not asked to consent to location use.). After legal review, add the business name, address, phone number, email address, privacy officer, terms date, and `LOCATIONQUEST_LEGAL_PAGES=on` to the server environment, then redeploy to clear the message. The `운영 점검` (Operational checks) link in the message opens the row that lists the missing settings. [User Tasks](PRIVACY-CANON.en.md#what-the-user-needs-to-do)

### Today's Tasks

At the top of the admin home screen, `오늘 할 일` (Today's tasks) lists pending work for your assigned roles and shows the count for each item. Items with a count above zero appear first. Click an item to open the screen where you can do the work. If you hold multiple roles, the items appear together.

| Role | Item | Screen It Opens |
| --- | --- | --- |
| Photo Reviewer | Photos awaiting review · Photos submitted through the AI app and accepted without location verification | Photo review · Photo review filtered to those photos |
| Place Manager | Place submissions awaiting review · Place candidates awaiting approval · Place features awaiting field verification · Places participants skipped in the last 30 days · Published places missing from a new version · Participant screen errors today | Submission review · Source version with candidates (Source Data if there are two or more versions) · Field verification · Field results · Source Data · Field errors |
| Quest Publisher | Course drafts awaiting publication · Courses that cannot be completed | Courses |
| Quest Editor | Course drafts being edited | Courses |

Below that, `운영 현황` (Operations overview) shows counts for today and the last 7 days. It covers missions issued, photos received, approvals (including automatic server approvals), retake requests, timeouts, course completions, photos received through the AI app, AI app submissions awaiting review, and new members. Daily counts start at midnight Korea time. If you only have the Super Admin role, there is no pending work. The home screen shows `운영 현황` (Operations overview) and the `계정·권한 열기` (Open accounts and permissions) button in the header, with no `오늘 할 일` (Today's tasks) section.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Today's tasks and operations overview for course staff (publishers and editors)](../evidence/operator-guide/24-home-course-phone.jpg) | ![Today's tasks and operations overview for course staff (publishers and editors)](../evidence/operator-guide/24-home-course-desktop.jpg) |
| ![Photo reviewer's view showing 1 photo awaiting review and the longest wait time](../evidence/operator-guide/25-home-review-phone.jpg) | ![Photo reviewer's view showing 1 photo awaiting review and the longest wait time](../evidence/operator-guide/25-home-review-desktop.jpg) |

## 2. Operator accounts and roles

Super admins manage operator accounts in the `계정·권한` (Accounts and permissions) menu. The table at the top shows the ID, roles, and password status of every operator account. Select an ID to see that account’s permissions and records below the table. Before you select an account, your own account appears as `<아이디> · 내 계정` (<ID> · My account).

**Create an account.** In `운영자 계정 만들기` (Create operator account), enter an ID (3~32 characters, starting with a lowercase English letter), at least one role, and the reason for creating the account. The person who will use the account enters `첫 비밀번호` (Initial password) and `첫 비밀번호 확인` (Confirm initial password), then selects `운영자 계정 만들기` (Create operator account). If the ID already exists, `이미 있는 아이디입니다.` (This ID already exists.) appears. The operator signs in at `/admin/login` with that ID and password.

**Grant and revoke roles.**

1. Select the ID in the table.
2. Set `역할` (Role) and `권한 변경` (Permission change) (grant or revoke), enter `변경 사유` (Reason for change), and select `권한 변경` (Change permissions).
3. `최근 권한 변경` (Recent permission changes) records the role, whether it was granted or revoked, the reason, the time, and who made the change. Account creation and password commands are logged in `계정 기록` (Account record).

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Operator account table and permissions for My account](../evidence/operator-guide/04-accounts-phone.jpg) | ![Operator account table and permissions for My account](../evidence/operator-guide/04-accounts-desktop.jpg) |

- If another super admin changes the same account’s permissions after you open the page and before you submit your change, `권한이 바뀌었습니다. 현재 권한을 다시 확인하세요.` (Permissions have changed. Check the current permissions again.) appears. When the page refreshes, review the current permissions and make your change again.
- If there is only one super admin, you cannot revoke that person’s super admin role (`마지막 최고관리자 권한은 철회할 수 없습니다.` (You cannot revoke the last super admin’s permissions.)). If two super admins revoke each other’s role at the same time, one remains.
- Revoking access blocks the operator starting with their next request. Game participant accounts cannot receive operator roles.
- IDs that start with `op-` identify accounts that received roles transferred from participant accounts when operator accounts were separated (2026-12-06). If `비밀번호` (Password) shows `아직 없음` (None yet), the account cannot sign in. In the production DB, the course registration command uses `op-e0ec472a`. Its roles were revoked on 2026-12-16 at the user's instruction. Grant the place manager and quest publisher roles only while registering, with the user's approval, and revoke them afterward. If someone needs to do that work, create a new operator account for them. Once you designate another account for the registration command, revoke all roles from the `op-` account. The account and its records are retained. [Migrated accounts](OPERATOR-SECURITY-CANON.en.md#migrated-accounts)
- An entry such as `reward_admin(예전 역할)` (reward_admin (legacy role)) in the role column means the role is no longer granted. To remove it, select `reward_admin(예전 역할, 철회만)` (reward_admin (legacy role, revoke only)) under `역할` (Role) and select `철회` (Revoke).

### Operators who forgot their password

The DB owner resets the password by passing the account ID to the password command (see below under [Initial setup steps](#initial-setup)). The reset ends all operator sessions for that account, and `계정 기록` (Account record) shows `비밀번호 정함 · DB 소유자의 비밀번호 명령` (Password set · DB owner’s password command).

## 3. Programs and participants

Publishers register programs, and super admins register participants.

1. As a publisher, open `프로그램과 참가자` (Programs and participants) → enter `프로그램 이름` (Program name). To let anyone join without applying, select `누구나 참가` (Anyone can join) → select `프로그램 등록` (Register program).
2. As a super admin, open `프로그램과 참가자` (Programs and participants) → select a `프로그램` (Program) → enter a nickname or account ID in `참가자 닉네임` (Participant nickname) → select `참가자 등록` (Register participant).

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Publisher’s screen with a new program name entered](../evidence/operator-guide/06-program-phone.jpg) | ![Publisher’s screen with a new program name entered](../evidence/operator-guide/06-program-desktop.jpg) |
| ![Super admin’s screen with a participant nickname entered for a program](../evidence/operator-guide/07-participant-phone.jpg) | ![Super admin’s screen with a participant nickname entered for a program](../evidence/operator-guide/07-participant-desktop.jpg) |

- Players can receive missions from a program’s courses only after they are registered as participants or join a `누구나 참가` (Anyone can join) program.
- Registering the same person again preserves their existing participation record and mission history.

## 4. Upload source data and approve place candidates

Place managers handle this. The server computes the file’s SHA-256, determines the data reference date, and applies predefined rules to generate place candidates. The server does not store the file itself, so keep the original under the same filename in the source data archive folder on the Mac ([Archive location](SOURCE-PIPELINE-CANON.en.md#storage-locations)).

The server accepts three types of files. For standard data (parks, bridges, libraries, and museums), use the JSON that `db/places/get_standard.py` downloads from the Public Data Portal and saves. For spatial data from Gwangju, Gyeonggi-do (parks, bridges, and landmark buildings), upload the ZIP as downloaded from the data page. The nationwide bus stop location file exceeds 1MB, so run `python3 -I src/features/manage-sources/cut_bus_stops.py <받은 파일> <보관 폴더>` from the repository directory to extract only the Gwangju rows, then upload the resulting `bus-stops-41610-<정보수집일>.csv`. The command prints the SHA-256 of both the nationwide file and the extracted file, so archive both files together. [Accepted source data and rules](SOURCE-PIPELINE-CANON.en.md#accepted-data)

1. Open `원천 자료·판본` (Source data and versions) → select `데이터셋` (Dataset), `지역` (Region), and `파일(JSON·ZIP·CSV, 1MB 이하)` (File (JSON, ZIP, or CSV, up to 1MB)), then select `파일 올리기` (Upload file).
2. On the version page, check the filename, size in bytes, SHA-256, data reference date, candidate count, and counts by exclusion reason. In testing, the standard park file yielded 46 candidates from 217 rows after excluding 151 rows outside Gwangju and 20 rows for excluded facilities. The 2026-11-09 bus stop file version has 1,145 candidates from 1,373 lines after excluding 125 ineligible facilities, 64 entries without a stop number, and 39 entries without coordinates. Candidates appear 100 at a time. Select `다음 후보` (Next candidates) to move to the next page, or enter text in `후보 이름` (Candidate name) to search.
3. Open a candidate. If `두 번째 자료` (Second source) shows a place from another dataset with the same type and name within 15m, you can select `다른 자료에 같은 종류·이름이 15m 안에 있음` (Another source has a place of the same type and name within 15m) under `확인 근거` (Verification basis). If there is no match, check the site in person and select `현장에서 찍을 것과 길을 확인함` (Verified what to photograph and the route on site).
4. Select one `찍을 것` (What to photograph), enter a `사유` (Reason), and select `승인하고 공개` (Approve and publish). If a place cannot be published, enter the reason and select `후보 제외` (Exclude candidate).

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![File upload form on the source data page](../evidence/operator-guide/08-sources-phone.jpg) | ![File upload form on the source data page](../evidence/operator-guide/08-sources-desktop.jpg) |
| ![Hash, reference date, and candidate list for the standard park file version](../evidence/operator-guide/09-snapshot-phone.jpg) | ![Hash, reference date, and candidate list for the standard park file version](../evidence/operator-guide/09-snapshot-desktop.jpg) |
| ![Park candidate with a second source match within 15m and the approval form](../evidence/operator-guide/10-candidate-phone.jpg) | ![Park candidate with a second source match within 15m and the approval form](../evidence/operator-guide/10-candidate-desktop.jpg) |
| ![Version list after publishing three candidates](../evidence/operator-guide/11-sources-after-phone.jpg) | ![Version list after publishing three candidates](../evidence/operator-guide/11-sources-after-desktop.jpg) |
| ![2026-11-09 bus stop file version with 1,373 lines, 1,145 candidates, and counts by exclusion reason](../evidence/operator-guide/71-bus-stop-snapshot-phone.jpg) | ![2026-11-09 bus stop file version with 1,373 lines, 1,145 candidates, and counts by exclusion reason](../evidence/operator-guide/71-bus-stop-snapshot-desktop.jpg) |
| ![Bus stop candidates 101–200 after selecting Next candidates](../evidence/operator-guide/72-bus-stop-candidates-phone.jpg) | ![Bus stop candidates 101–200 after selecting Next candidates](../evidence/operator-guide/72-bus-stop-candidates-desktop.jpg) |

- Uploading the same file again opens the existing version.
- For a new file in the same dataset, the server compares source IDs with the previous version and shows `추가 · 없어짐 · 바뀜` (Added · Removed · Changed). If the candidate count drops by more than half, the server skips saving the version and displays `직전 판본보다 후보가 절반 넘게 줄어 저장하지 않았습니다. 파일이 잘렸는지 확인하세요.` (The candidate count dropped by more than half compared with the previous version, so the file was not saved. Check whether the file was truncated.).
- If a published place is missing from the new version, the source data list, operator home page, and place page flag it. The system also matches places that have a source ID in their source details, such as stops, bridges, and parks on registered courses, against versions uploaded for the same region (`gyeongan`). The place stays published, so verify it on site, then correct it or stop issuing new missions for it. If the new version changed the source row for a place feature, follow [Place features changed by a new version](#19-place-features-changed-by-a-new-version).
- Approval is blocked if a published place with the same name is within 100m. Update the existing place or exclude the candidate.

## 5. Create a course draft

The editor performs these steps.

1. Open the `원천 자료·판본` (Source Data and Versions) menu, then open the version in which the locations were published.
2. In `코스 초안 만들기` (Create Course Draft), select the published locations in mission order. The form numbers them in the order you select them.
3. Select a `프로그램` (Program), enter a `코스 제목` (Course Title), and click `코스 초안 만들기` (Create Course Draft) to open the draft screen.
4. For each mission, check `공개 장소` (Published Location), `검수 입구` (Reviewed Entrance), `사진 조건` (Photo Requirements), and `제한 시간(분)` (Time Limit in Minutes). If you make changes, click `초안 저장` (Save Draft). Use `미션 추가` (Add Mission) and `미션 삭제` (Delete Mission) to change the number of missions.

The server fills in each time limit based on the walking route from the previous location. In testing, the time limits for three nearby parks were 13 minutes, 10 minutes, and 10 minutes. To start without source data, open `새 코스` (New Course) in the `코스·퀘스트 초안` (Course and Quest Drafts) menu, enter the course name, program, and region code, and click `초안 만들기` (Create Draft).

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Draft form with three published parks selected in order](../evidence/operator-guide/12-draft-from-sources-phone.jpg) | ![Draft form with three published parks selected in order](../evidence/operator-guide/12-draft-from-sources-desktop.jpg) |
| ![Draft screen for editing the locations, entrances, photo requirements, and time limits of three missions](../evidence/operator-guide/13-draft-phone.jpg) | ![Draft screen for editing the locations, entrances, photo requirements, and time limits of three missions](../evidence/operator-guide/13-draft-desktop.jpg) |

- If someone else saves the draft before you do, you see `초안이 바뀌었습니다. 새로고침한 뒤 다시 확인하세요.` (The draft has changed. Refresh the page and review it again.)
- To discard a draft you no longer need, select `초안 폐기` (Discard Draft), then `이 초안 폐기` (Discard This Draft). The app records who discarded it and when.

### Pre-publish checklist and save history

The top of the draft screen shows `게시 준비 완료` (Ready to Publish) or `보완할 것 N개` (N Items to Fix). The checklist shows every issue with its mission number. It flags locations where new issuance has stopped, closed or merged locations, changed location details, locations outside the course region, unreviewed entrances, entrances with more than one item to mark, missing or expired product price observations, and missions that duplicate the preceding mission. The checklist uses the saved version, so click `초안 저장` (Save Draft) after making changes to run the checks again. If any issues remain, the app blocks preview and publishing for the same reasons.

At the bottom of the screen, `저장 이력` (Save History) records each version's status, mission count, title, save time, and who saved it.

The draft's origin appears below the course name. `직접 작성` (Created Manually) means it started from `새 코스` (New Course) on this screen. `원천 자료 규칙으로 만듦` (Created Using Source Data Rules) means it started from `코스 초안 만들기` (Create Course Draft) in [Source Data](#5-create-a-course-draft). `AI 보조(운영 MCP)` (AI-Assisted via Operations MCP) means an AI app connected by an editor saved the draft through Operations MCP. Drafts created before the app started recording the origin have no origin label. All drafts go through the same checklist and preview, and publishing is available only from this screen.

In `편집 중인 코스` (Courses Being Edited), drafts saved by an AI app have an extra line such as `AI 앱 Claude · <저장 시각> 저장 · 연결 중` (AI app Claude · Saved at <save time> · Connected) to distinguish them from drafts created by people. The draft screen shows a `AI 앱이 저장한 초안` (Draft Saved by an AI App) box.

- `앱` (App) and the save time identify which AI app saved the draft and when.
- `연결 <ID 앞 8자> · <운영자 아이디> 계정이 <시각>에 승인` (Connection <first 8 characters of ID> · Approved by account <operator ID> at <time>) shows which editor connected the app and when they approved it. Drafts with the same connection ID were saved through the same connection.
- For the connection status, `연결 중 · <시각>에 끝남` (Connected · Expires at <time>) means the app can still save more drafts. The status changes to `연결 끝남` (Connection Expired) 12 hours after approval. It changes to `연결 끊김` (Disconnected) if the editor disconnects the app in the `AI 연결` (AI Connections) menu or approves the same app again. Saved drafts remain available after the connection expires or is disconnected.
- AI apps cannot publish courses. The publisher must use [Preview](#6-preview-publish-and-stop-new-issuance) to check the mission text and time limits, then click `검수한 코스 게시` (Publish Reviewed Course) to make the course available to participants. The origin stays the same when an editor makes and saves changes, and version 1 in `저장 이력` (Save History) shows `AI 앱(<이름>)이 저장` (Saved by AI App (<name>)).

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Courses Being Edited list showing the app, save time, and Connected or Connection Expired status for the two AI app drafts only](../evidence/operator-guide/69-ai-drafts-phone.jpg) | ![Courses Being Edited list showing the app, save time, and Connected or Connection Expired status for the two AI app drafts only](../evidence/operator-guide/69-ai-drafts-desktop.jpg) |
| ![Draft saved by an AI app showing Claude, the save time, the connection and approving editor, the Connected status, and publishing guidance](../evidence/operator-guide/33-draft-origin-phone.jpg) | ![Draft saved by an AI app showing Claude, the save time, the connection and approving editor, the Connected status, and publishing guidance](../evidence/operator-guide/33-draft-origin-desktop.jpg) |

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Draft with 2 items to fix because new issuance stopped for a location and a mission is duplicated](../evidence/operator-guide/30-draft-checklist-phone.jpg) | ![Draft with 2 items to fix because new issuance stopped for a location and a mission is duplicated](../evidence/operator-guide/30-draft-checklist-desktop.jpg) |
| ![Save history through version 5, which fixes the checklist issues](../evidence/operator-guide/31-draft-ready-phone.jpg) | ![Save history through version 5, which fixes the checklist issues](../evidence/operator-guide/31-draft-ready-desktop.jpg) |

### Unsaved input

If a draft or location form fails to save because permissions changed, someone else saved first, or the connection dropped, the input stays in that tab. When you reopen the same screen, you see `저장하지 못한 입력이 이 탭에 있습니다` (This tab has unsaved input), along with `입력 복원` (Restore Input) and `버리기` (Discard). Click `입력 복원` (Restore Input), then save. If your session ends and you sign in again, the app does not restore the remaining input.

- Unsaved input is visible only in that tab. It does not appear in other tabs or browsers.
- Saving clears the unsaved input. Clicking `로그아웃` (Log Out) at the bottom of the menu clears any input left in that tab. After you sign in again, the app clears input left in other tabs when you open the edit screen without restoring it.
- If someone else saves the same draft in the meantime and changes its version, the app does not restore the input.

![Draft screen asking whether to restore an unsaved title (phone 390px)](../evidence/operator-guide/32-kept-input-phone.jpg)

## 6. Preview, publish, and stop new issuance

The publisher performs these steps.

1. Open the `코스·퀘스트 초안` (Course and Quest Drafts) menu and select the draft under `편집 중인 코스` (Courses Being Edited).
2. Click `미리보기` (Preview) to check the mission text and time limits participants will see.
3. Click `검수한 코스 게시` (Publish Reviewed Course). The course moves to `게시한 코스` (Published Courses), and participants start receiving missions.
4. To stop issuing new missions, expand `새 발급 중지` (Stop New Issuance) for the course under `게시한 코스` (Published Courses), enter a `변경 사유` (Reason for Change), and click `새 발급 중지` (Stop New Issuance). To resume, click `새 발급 재개` (Resume New Issuance) in the same place.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Preview showing the text and time limits for three missions](../evidence/operator-guide/14-preview-phone.jpg) | ![Preview showing the text and time limits for three missions](../evidence/operator-guide/14-preview-desktop.jpg) |
| ![Entering a reason to stop new issuance for a published course](../evidence/operator-guide/15-stop-phone.jpg) | ![Entering a reason to stop new issuance for a published course](../evidence/operator-guide/15-stop-desktop.jpg) |

- If the draft or a location changes after you preview it, the app blocks publishing and shows `미리보기와 현재 자료가 달라졌습니다. 미리보기를 다시 여세요.` (The current data differs from the preview. Open the preview again.)
- To update a published course, create a new draft and publish it. Mission text, deadlines, submissions, and decisions for missions already issued stay the same.
- After you stop new issuance, participants can still submit photos by the deadlines for missions they already received.
- If a location edit makes a course impossible to complete, the operations home screen and the course screen show `완주할 수 없는 코스` (Course Cannot Be Completed). Click `코스 다시 열기` (Reopen Course) to open a new version with the same mission order and carry over the records of participants already in progress.
- `게시한 코스 N개` (N Published Courses) shows the total number of courses published to date. The list shows 50 at a time, starting with the newest versions. If there are more than 50, click `다음 코스` (Next Courses) below the list. The current range appears as `51–61번째` (Items 51–61), for example. The `편집 중인 코스` (Courses Being Edited) heading also shows the total. If there are more than 50, the list shows the 50 most recently edited courses.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![First page of published courses (the 40 courses added for testing display the start of their IDs in place of names)](../evidence/operator-guide/38-courses-phone.jpg) | ![First page of published courses (the 40 courses added for testing display the start of their IDs in place of names)](../evidence/operator-guide/38-courses-desktop.jpg) |
| ![Registered courses on the second page, opened with Next Courses](../evidence/operator-guide/39-courses-next-phone.jpg) | ![Registered courses on the second page, opened with Next Courses](../evidence/operator-guide/39-courses-next-desktop.jpg) |

## 7. Photo Review

Photo reviewers handle this task. The server approves photos taken within 15m of the capture point that pass file checks, so they do not appear in the queue. The queue includes photos with missing location data, photos taken outside the 15m radius, duplicate files, solid-color images, photos with travel times that are too short, and photos submitted with the exact coordinates of the capture point. Photos submitted through AI apps such as Claude or ChatGPT, or through web-based AI chats, always appear in the queue because they lack location data. They carry the label `AI 앱 제출(앱 이름)` (Submitted via AI app [app name]). Photos for missions accepted through an AI app without location data carry the label `위치 미확인 수락` (Accepted without location verification). Select `AI 앱 제출·위치 미확인 수락` (AI app submissions and acceptances without location verification) above the queue to show only these photos.

1. Open `사진 심사` (Photo Review) from the menu. To apply the same decision to multiple photos, select their checkboxes or select `모두 고르기` (Select all). Then select a decision button and select `… 저장` (Save as …) in the `고른 사진 N장을 …으로 저장할까요?` (Save N selected photos as …?) prompt. If you select `취소` (Cancel), the photos stay selected.
2. To review one photo at a time, select `자세히 보기` (View details). Check the mission text, the distance to the capture point, the location accuracy, and whether the original EXIF data is present.
3. Choose a `판정` (Decision) (approve, request a retake, or mark as failed), enter the `참가자에게 표시할 판정 사유` (Decision reason shown to the participant), and select `판정 저장` (Save decision).
4. In `지난 판정` (Past decisions), find a decision and change it along with its reason. Scores and rankings reflect the updated decision, and the previous decision stays in the history.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Photo review queue with one photo taken 164m from the capture point](../evidence/operator-guide/16-submissions-phone.jpg) | ![Photo review queue with one photo taken 164m from the capture point](../evidence/operator-guide/16-submissions-desktop.jpg) |
| ![Distance, EXIF data, and decision form for one photo](../evidence/operator-guide/17-submission-phone.jpg) | ![Distance, EXIF data, and decision form for one photo](../evidence/operator-guide/17-submission-desktop.jpg) |
| ![Approved photo in past decisions](../evidence/operator-guide/18-decided-phone.jpg) | ![Approved photo in past decisions](../evidence/operator-guide/18-decided-desktop.jpg) |

## 8. Other Screens for Place Managers

- `제보 심사` (Report Review). Open participant place reports and suggested edits in the order they arrived. Enter a `판정` (Decision) (publish, request more information, or reject) and a `판정 사유` (Decision reason), then select `판정 저장` (Save decision) to return to the review queue.
- `장소` (Places). Publish new places directly, edit published places, or pause issuance of new missions for them. The Places page reloads when you open it from another operations screen because it uses location and camera access to set the capture point on-site and verify features with photos.
- `현장 결과` (Field Results). View results by place for the last 30 days, including how many participants skipped each place and why.
- `현장 오류` (Field Errors). View counts by error type for camera, location, photo upload, and screen errors on participant screens. Map errors are split into `지도` (Map, exploration) and `전투` (Battle). Battles that failed to open are counted under `전투가 열리지 않음` (Battle did not open).

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Place manager's operations home screen](../evidence/operator-guide/19-home-place-phone.jpg) | ![Place manager's operations home screen](../evidence/operator-guide/19-home-place-desktop.jpg) |
| ![Report review, published place list, and new place form on the Places screen](../evidence/operator-guide/20-places-phone.jpg) | ![Report review, published place list, and new place form on the Places screen](../evidence/operator-guide/20-places-desktop.jpg) |

### Finding Places

On the `장소` (Places) screen, `공개 장소 N곳` (N published places) includes places where new mission issuance is paused. The list is sorted by name and shows 100 places per page.

1. Enter part of the name in `장소 이름` (Place name) and press Enter. The heading changes to something like `‘공원’ 장소 11곳` (11 places matching ‘park’), and the list shows only places whose names contain the text you entered.
2. If there are more than 100 places, select `다음 장소` (Next places) below the list. The current range appears below the list, for example `101–134번째` (Entries 101–134). Select `처음부터` (Back to start) to return to the first page.
3. `검수할 제보` (Reports to review) shows the earliest 50 reports, and its heading shows the total count. If there are more than 50 reports, `먼저 들어온 50건을 보여 줍니다.` (Showing the first 50 reports received.) appears. When you review a report, the next one appears.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![First page of 138 published places](../evidence/operator-guide/35-places-phone.jpg) | ![First page of 138 published places](../evidence/operator-guide/35-places-desktop.jpg) |
| ![Entries 101–138 after selecting Next places](../evidence/operator-guide/37-places-next-phone.jpg) | ![Entries 101–138 after selecting Next places](../evidence/operator-guide/37-places-next-desktop.jpg) |
| ![Places with park in their names](../evidence/operator-guide/36-places-search-phone.jpg) | ![Places with park in their names](../evidence/operator-guide/36-places-search-desktop.jpg) |

### Place Version History

At the bottom of the Places screen, `판본 이력` (Version history) shows the fields that changed (name, type, area, address, entrance, product price), the publication reason, the time, and who published each version.

1. To restore earlier values, select `이 판본 값으로 양식 채우기` (Fill form with values from this version) for that version.
2. The form fills with the values from that version and displays `판본 N의 값을 양식에 채웠습니다.` (Filled the form with values from version N.) The changes are still unpublished.
3. Check the values, enter a `공개 사유` (Publication reason), and select `장소 공개` (Publish place) to create a new version. Earlier versions and missions already accepted stay as they were.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![History showing version 2 with a corrected name and version 1 as first published](../evidence/operator-guide/28-place-history-phone.jpg) | ![History showing version 2 with a corrected name and version 1 as first published](../evidence/operator-guide/28-place-history-desktop.jpg) |
| ![Place form filled with values from version 1](../evidence/operator-guide/29-place-refill-phone.jpg) | ![Place form filled with values from version 1](../evidence/operator-guide/29-place-refill-desktop.jpg) |

- If someone else publishes an update after you fill the form, `이 장소가 먼저 수정됐습니다. 새로고침한 뒤 비교하세요.` (Someone else updated this place first. Refresh the page and compare the values.) appears.

## 9. Operations Switches

Super admins manage these switches. Use them when an incident requires a temporary pause across the service. To pause a single course, see [6. Pause New Mission Issuance for a Course](#6-preview-publish-and-stop-new-issuance). To pause a single place, use the place controls in [8. Place Management](#8-other-screens-for-place-managers).

1. Open `설정` (Settings) from the menu. The top line shows which switches are on. If they are all off, it shows `모든 기능이 평소대로 동작합니다.` (All features are operating normally.)
2. Choose the switch to change.
   - `새 미션 발급 중지` (Pause new mission issuance). Participants cannot accept new missions in any course. They see `지금은 새 미션을 받을 수 없습니다. 잠시 뒤 다시 누르세요.` (New missions are unavailable right now. Try again shortly.) They can still submit photos for missions they already accepted until the deadline.
   - `장소 제보 접수 중지` (Pause place report submissions). The service stops accepting place reports from participants. Place managers can still publish places directly and approve candidates from source data.
   - `사진 자동 승인` (Automatic photo approval). Turn this off to send even photos taken within 15m of the capture point to the photo review queue. Turn it back on to apply the same approval criteria to queued photos on the next check.
3. Enter a `변경 사유` (Reason for change) and select `운영 스위치 저장` (Save operations switches). If another super admin changed the settings after you opened the screen, the page shows the updated values and discards your save attempt.
4. `최근 변경` (Recent changes) records the version, which switches were on, the reason, the time, and who made the change.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Operations switches screen with all features operating normally](../evidence/operator-guide/50-settings-phone.jpg) | ![Operations switches screen with all features operating normally](../evidence/operator-guide/50-settings-desktop.jpg) |
| ![Status line and recent changes after pausing new mission issuance](../evidence/operator-guide/51-settings-stopped-phone.jpg) | ![Status line and recent changes after pausing new mission issuance](../evidence/operator-guide/51-settings-stopped-desktop.jpg) |

## 10. Change and Access Records

Super admins use these records. Open `변경·접속 기록` (Change and Access Records) from the menu. The screen shows 50 records at a time, newest first. It includes operator account creation and password setup, permission changes, pausing and resuming new mission issuance for places and courses, course publication and draft removal, decisions on photos, place reports, and place candidates, member suspensions, on-site verification of place features, saves and releases of Argos copy, saves and map publications of buildings, access to operations screens, and failed operator logins. The record excludes photos the server approved automatically.

1. Select a `종류` (Type). The default is `전체` (All).
2. Enter an operator ID in `담당자 또는 대상 계정` (Actor or target account) to see actions they took, changes to their account or permissions, and failed logins for that account. Records from before operator accounts were separated (2026-12-06) belong to participant accounts and display as `참가자 <닉네임>` (Participant &lt;nickname&gt;). Search for them by nickname or account ID.
3. In `대상 이름에 든 글자` (Target name contains), enter part of a place name, course name, screen URL, nickname, copy ID, or building ID.
4. Set the range with `시작일` (Start date) and `종료일` (End date). Dates use Korea local time, and the range includes both dates.
5. Select `기록 보기` (View records). To see older records, select `다음 50건` (Next 50 records) at the bottom.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![All recent change and access records](../evidence/operator-guide/26-audit-phone.jpg) | ![All recent change and access records](../evidence/operator-guide/26-audit-desktop.jpg) |
| ![Records for one place manager showing failed logins, pauses and resumptions of new mission issuance for places, and screen access](../evidence/operator-guide/27-audit-person-phone.jpg) | ![Records for one place manager showing failed logins, pauses and resumptions of new mission issuance for places, and screen access](../evidence/operator-guide/27-audit-person-desktop.jpg) |

- If the target name is blue, select it to open the corresponding screen. If the super admin lacks the role required to access that screen, only the name appears.
- Failed logins include incorrect operator passwords and attempts that exceed the limit (records from before 2026-12-06 also include incorrect authenticator app codes and registration codes). The screen shows only the first 8 characters of the value derived from the connection address using a server key. This lets you see only whether failures repeatedly came from the same address.
- This screen is read-only. Records cannot be edited or deleted through it. The system deletes screen access and failed login records after 1 year and keeps the remaining records indefinitely.

## 11. Scheduled jobs and photo rechecks

Super admins and photo reviewers can open this screen. Photos are checked as soon as they are submitted. Cleanup runs after a photo submission, mission acceptance, operator sign-in, or AI app connection, at most once per hour per server (the hourly scheduled job was removed on 2026-12-12).

1. Open `예약 작업` (Scheduled Jobs) from the menu. The `마지막 완료` (Last Completed) timestamp appears at the top. If the last run failed, `마지막 실행이 실패했습니다. 아래 표의 오류 코드를 확인하세요.` (The last run failed. Check the error code in the table below.) appears in red. If there are no run records, `아직 실행 기록이 없습니다. 사진 접수, 미션 수락, 운영자 로그인, AI 앱 연결 뒤 첫 정리가 돕니다.` (There are no run records yet. The first cleanup runs after a photo submission, mission acceptance, operator sign-in, or AI app connection.) appears.
2. In `최근 실행 50번` (Last 50 Runs), review each run’s start time, result, duration, number of photos checked, number of unsubmitted photos and expired login sessions deleted, and deployed version. Possible results are `완료` (Completed), `일부 다음에 다시` (Retry Some Next Time) (some photos could not be checked and will be retried on the next run), `실패 (오류 코드)` (Failed (Error Code)), and `끝을 기록하지 못함` (Completion Not Recorded) (the run stopped before it finished).
3. In `재시도 한도를 넘긴 사진 검사` (Photo Checks That Exceeded the Retry Limit), photo reviewers click `다시 검사` (Recheck) for a photo that could not be checked after four attempts. The photo returns to the queue and is checked again immediately. The same button appears on the photo screen (`자세히 보기` (View Details)). If the photo has already been requeued or reviewed, `이미 다시 검사 중이거나 판정한 사진입니다.` (This photo is already being rechecked or has already been reviewed.) appears.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Last completion time, one photo that exceeded the retry limit, and run records with different results](../evidence/operator-guide/52-jobs-phone.jpg) | ![Last completion time, one photo that exceeded the retry limit, and run records with different results](../evidence/operator-guide/52-jobs-desktop.jpg) |

## 12. Pause places missing from a new version

Place managers perform this task. When they upload a new file for the same dataset, `공개 장소에 미치는 영향` (Impact on Published Places) appears under `직전 판본과 비교` (Compare with Previous Version) on the version screen.

1. For each place, check whether it is missing or changed in the new version, which open courses include it, and how many missions are in progress. Places missing from the new version are selected by default.
2. Select the places to pause until they can be verified on site and enter a `중지 사유` (Reason for Pausing). To also stop missions that participants have already received, select `진행 중 미션도 취소` (Also Cancel In-Progress Missions).
3. Click `고른 장소 새 발급 중지` (Pause New Mission Issuance for Selected Places). If any selected place has changed since you opened the screen, the system pauses none of them and displays `먼저 바뀐 곳이 있습니다.` (One or more places have already changed.) Refresh the page and select the places again.
4. Paused places show `이미 멈춤` (Already Paused). After verifying a place, use `새 발급 재개` (Resume New Mission Issuance) on its place screen to reopen it.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Published places missing from the new version, counts of open courses and in-progress missions, and the pause form](../evidence/operator-guide/53-impact-phone.jpg) | ![Published places missing from the new version, counts of open courses and in-progress missions, and the pause form](../evidence/operator-guide/53-impact-desktop.jpg) |
| ![Screen showing Already Paused after the selected places were paused](../evidence/operator-guide/54-impact-paused-phone.jpg) | ![Screen showing Already Paused after the selected places were paused](../evidence/operator-guide/54-impact-paused-desktop.jpg) |

## 13. Operations report

Publishers and super admins can open this report. Use it to report the results of a test round.

1. Open `보고서` (Reports) from the menu, select a program, start date, and end date (Korea time), then click `보고서 보기` (View Report). On first opening, the report defaults to the first program and the 30 days ending today.
2. Review the counts of registered participants and participants who received missions during the period, photo submissions and review outcomes (automatic approval, operator approval, retake requested, and failure), and the median time to the first operator decision.
3. The `미션` (Missions) table counts missions issued during the period by their current status, across the whole program and by course version and place. The course table shows how many participants received their first mission during the period and how many of them completed the course.
4. Click `CSV 내려받기` (Download CSV) to get the same numbers in a file you can open in a spreadsheet app. It contains no account IDs, nicknames, or locations. The download is recorded in the operator access record. If 12 hours have passed since you signed in, the app takes you to the operator sign-in page and returns you to the same report after you sign in. Click `CSV 내려받기` (Download CSV) again.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Participant, photo review, and mission tables in the operations report for the selected program and date range](../evidence/operator-guide/55-report-phone.jpg) | ![Participant, photo review, and mission tables in the operations report for the selected program and date range](../evidence/operator-guide/55-report-desktop.jpg) |

## 14. Enroll participants with invite codes

Super admins perform this task. Invite codes let participants enroll without being registered individually by account ID.

1. In `새 초대 코드` (New Invite Code) on the `프로그램과 참가자` (Programs and Participants) screen, set the program, number of people who can use the code (1~1,000), and expiration time (Korea time, within 30 days), then click `초대 코드 만들기` (Create Invite Code).
2. The code (`XXXXX-XXXXX`) and invite URL appear only once. Send them to participants right away because you cannot view them again. The server does not retain the code itself.
3. Participants open the invite URL or enter the code at `/account/join`, then click `참가하기` (Join). If a participant has no account, the app creates an anonymous account and takes them to the program’s open courses.
4. In the `초대 코드` (Invite Codes) list, review each code’s status (available, fully used, expired, or revoked), use count, and expiration time. To block a code sent by mistake, enter a reason in `코드 취소` (Revoke Code).

- If the same person enters the code again, the app sends them back to the program without counting another use.
- An account that enters an incorrect code 10 times in an hour cannot enter any codes for one hour.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![List of four invite codes with different statuses and the new invite code form](../evidence/operator-guide/56-invites-phone.jpg) | ![List of four invite codes with different statuses and the new invite code form](../evidence/operator-guide/56-invites-desktop.jpg) |
| ![Code and invite URL displayed only once, immediately after the invite code is created](../evidence/operator-guide/57-invite-made-phone.jpg) | ![Newly created invite code shown as available at the top of the list](../evidence/operator-guide/57-invite-made-desktop.jpg) |
| ![Join screen opened from the invite URL with the code already filled in](../evidence/operator-guide/58-join-phone.jpg) | ![Join screen opened from the invite URL with the code already filled in](../evidence/operator-guide/58-join-desktop.jpg) |

## 15. Verify place features

Place managers perform this task. When you approve a candidate from the source data, the park facilities listed in its original row appear under `장소 특징` (Place Features) on the place screen. A facility also listed in another park dataset is marked `두 자료 일치` (Two Sources Agree). A facility listed in only one dataset is marked `자료만` (Source Data Only). For bridges on registered courses, a stream gets `두 자료 일치` (Two Sources Agree) when Gwangju’s stream data and OpenStreetMap give it the same name. For bus stops, the sign number is marked `위치 일치(값은 한 자료)` (Location Matches (Value from One Source)). An entry in the source data does not tell you whether the feature is visible from the photo location, so missions use only features verified on site. To verify a feature, take a phone to the photo location. [On-site verification canonical spec](SOURCE-PIPELINE-CANON.en.md#on-site-verification)

1. Open `현장 확인` (On-site Verification) from the operations menu or `현장 확인을 기다리는 장소 특징` (Place Features Awaiting On-site Verification) from today’s tasks. Each course shows counts of features awaiting verification, features verified on site, and source discrepancies. Places outside any course appear under `코스에 없는 장소` (Places Outside Courses).
2. Select the course you plan to visit. Places appear in course order, and each feature has a question that tells you what to look for (`정류장 표지판의 번호가 54056인가?` (Is the number on the bus stop sign 54056?), `다리 아래 하천 이름이 경안천인가?` (Is the stream under the bridge Gyeongancheon Stream?)). `사진 찍고 확인하기` (Take Photo and Verify) appears directly below the question. Select `근거 자료` (Supporting Evidence) to expand the verification status and source file details (source name, original record number, and first 12 characters of the SHA-256 hash). Places with no recorded features have nothing to verify and appear together on one line at the bottom under `특징을 기록하지 않은 장소` (Places Without Recorded Features), with their course numbers.
3. At the photo location, select `사진 찍고 확인하기` (Take Photo and Verify) and grant camera and location access. The distance to the photo location appears at the bottom of the screen. Make sure the sign or stream is visible, then tap `사진 찍기` (Take Photo).
4. If you take the photo more than 15m from the photo location or the location error exceeds 30m, `확인 결과 저장` (Save Verification Result) is disabled and the distance is shown. Move closer and tap `다시 찍기` (Retake Photo). The system retains only the distance to the photo location and discards the coordinates.
5. Select an option under `확인 결과` (Verification Result).
   - `맞음` (Matches) allows you to leave the note blank. When you save, the feature becomes `현장 확인` (Verified On Site), and the mission generated from it appears immediately in [Rule-based mission candidates](#18-generate-mission-candidates-from-rules).
   - For `다름` (Differs), enter the `현장에서 본 값` (Value Observed On Site) (for example, the actual number on the sign) and the `사유` (Reason).
   - For `현장에 없음` (Missing On Site), enter the `사유` (Reason).
   Features marked Differs or Missing On Site are excluded from mission candidates and remain under `원천 차이` (Source Discrepancies) on the first screen, along with the file that supplied the value. Saved results cannot be changed.
6. For saved features, the course and place screens show the result, timestamp, person responsible, distance to the photo location, reason, and photo first. The first 12 characters of the photo’s SHA-256 hash and the source files appear under `근거 자료` (Supporting Evidence). For source discrepancies, the supporting evidence is expanded to show the source files and photo SHA-256 hash because the file that supplied the value is part of the evidence for the decision. Super admins can see the same details under `장소 특징 현장 확인` (On-site Verification of Place Features) in `변경·접속 기록` (Change and Access Records).
7. If you see a facility, a stream beside a bridge, or a bus stop sign number on site that does not appear in the data, open `특징 더하기` (Add Feature) on the place screen and select `사진 찍고 특징 더하기` (Take Photo and Add Feature). Take a photo under the same conditions and enter the feature type and name. The added feature is immediately marked `현장 확인` (Verified On Site).

If someone else saved first, `다른 담당자가 먼저 바꿨습니다. 새로고침하세요.` (Someone else updated this first. Refresh the page.) or `이미 확인 결과가 저장된 특징입니다. 새로고침하세요.` (A verification result has already been saved for this feature. Refresh the page.) appears.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![On-site verification tasks showing the number of features awaiting verification for each course](../evidence/operator-guide/64-field-checks-phone.jpg) | ![On-site verification tasks showing the number of features awaiting verification for each course](../evidence/operator-guide/64-field-checks-desktop.jpg) |
| ![Places in course order, a question and Take Photo and Verify for each feature, and collapsed supporting evidence](../evidence/operator-guide/65-field-course-phone.jpg) | ![Places in course order, the result for the verified bus stop number, and questions for the remaining features](../evidence/operator-guide/65-field-course-desktop.jpg) |
| ![Expanded supporting evidence for a bus stop number, showing the verification status and the original record number and SHA-256 for each of two files](../evidence/operator-guide/70-field-evidence-phone.jpg) | ![Expanded supporting evidence for a bus stop number, showing the verification status and the original record number and SHA-256 for each of two files](../evidence/operator-guide/70-field-evidence-desktop.jpg) |
| ![Save button disabled after a photo was taken 40m from the photo location](../evidence/operator-guide/66-field-far-phone.jpg) | ![Save button disabled after a photo was taken 40m from the photo location](../evidence/operator-guide/66-field-far-desktop.jpg) |
| ![Stream at the bridge marked Differs, with the value observed on site and the reason entered](../evidence/operator-guide/67-field-mismatch-phone.jpg) | ![Stream at the bridge marked Differs, with the value observed on site and the reason entered](../evidence/operator-guide/67-field-mismatch-desktop.jpg) |
| ![Source discrepancy showing a stream that differs from the on-site observation, three source files, and the photo with its SHA-256 hash](../evidence/operator-guide/68-source-differences-phone.jpg) | ![Source discrepancy showing a stream that differs from the on-site observation, three source files, and the photo with its SHA-256 hash](../evidence/operator-guide/68-source-differences-desktop.jpg) |

Screenshots 64~68 and 70 were taken on 2026-12-06 with a disposable database and a local app (21 registered courses, 69 features). The tester signed in with a place manager account and used Playwright Chromium with a virtual camera and a preset location. The photos show the virtual camera’s test image. Verification on a real phone and on site is still pending.

## 16. Build a Course from Rules

The quest editor opens `규칙으로 코스 짜기` (Build a Course from Rules) on the `코스` (Courses) screen.

1. Select a region, a time budget in minutes, a proportion of bus stops, and a seed. Select place types if needed. If you skip that selection, the builder uses all place types.
2. Select `코스 미리 보기` (Preview Course) to see the order of places, the walking distance from the previous place, the time limit for each mission, the estimated time, and the difficulty. The preview does not save the course. The same settings and seed produce the same course. Changing the seed changes the first place.
3. If the preview looks right, select a program, enter a `코스 제목` (Course Title), and select `이 코스로 초안 만들기` (Create Draft from This Course). The draft screen opens. Follow the same steps as in [5. Create a Course Draft](#5-create-a-course-draft) and [6. Preview, Publish, and Stop New Issuance](#6-preview-publish-and-stop-new-issuance).
4. If any places have changed since you previewed the course, the screen shows `미리 본 뒤 장소가 바뀌었습니다. 다시 미리 보세요.` (Places have changed since the preview. Preview the course again.)

The `행동 양식` (Action Templates) panel on the right lists mission formats and the place features they require. The builder currently creates drafts using only the sign template.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Order and time limits for a 7-place course built with a 60-minute budget](../evidence/operator-guide/60-compose-phone.jpg) | ![Order and time limits for a course built with a 60-minute budget, plus the list of action templates](../evidence/operator-guide/60-compose-desktop.jpg) |

## 17. Operations Check

After a deployment or a move to a new account, the super administrator opens `운영 점검` (Operations Check) from the menu. The screen checks server configuration and DB connections and marks each item as `정상` (OK), `확인 필요` (Needs Attention), or `참고` (Informational). The count of `확인 필요` (Needs Attention) items appears at the top. The screen shows only setting names and formats. It hides the values.

1. For each `확인 필요` (Needs Attention) item, follow the `할 일` (Action) instructions to fix the worker's secrets or bindings, or the DB connection.
2. If you changed environment variables, redeploy and refresh the screen. The server runs the checks each time you open the screen.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Operations Check in a local test environment, where CRON_SECRET, business information and terms publication, and local test settings need attention](../evidence/operator-guide/34-system-phone.jpg) | ![Operations Check in a local test environment, where CRON_SECRET, business information and terms publication, and local test settings need attention](../evidence/operator-guide/34-system-desktop.jpg) |

- The screenshot (retaken after the terms publication setting was added on 2026-12-06) shows a local test environment. It shows `확인할 것 3개` (3 items need attention) because `CRON_SECRET` is missing (this row was removed on 2026-12-12), the settings for publishing business information and terms are missing, and local test settings are present. In the production project, only the social login row should show `참고` (Informational) if social login is disabled. All other rows should show `정상` (OK). The `사업자 정보와 약관 공개` (Business Information and Terms Publication) row stays at `확인 필요` (Needs Attention) until the legal review of the privacy policy and location terms is complete and you enter the values. Participants receive no location consent prompt in the meantime, so enter the values before public launch.
- If `웹 DB 연결` (Web DB Connection) shows `확인 필요` (Needs Attention), the web server is connecting to the DB as the owner or through a role with administrative privileges. Switch to the pooled connection for the `lq_web_cf` role created in SQL and reapply execute permissions with `vercel env run -e production -- node scripts/apply-migrations.mjs --apply lq_web_cf lq_inspector_cf <판본>`.
- If `사진 검사 대기` (Photo Scan Queue) shows `확인 필요` (Needs Attention), a photo has been waiting for a file scan for more than 2 hours. Check the `사진 검사 DB 연결` (Photo Scan DB Connection) row first. With no scheduled rescan, the system scans the waiting photo when it receives the next one.

## 18. Generate Mission Candidates from Rules

The quest editor opens `규칙으로 미션 후보 만들기` (Generate Mission Candidates from Rules) on the course draft screen.

1. Enter a name in `장소 찾기` (Find a Place) and use `고르기` (Select) to choose 1~10 places. The selection order sets the mission order and determines how time limits are calculated. Use `빼기` (Remove) to remove a place.
2. `씨앗` (Seed) defaults to today's date. Select `후보 보기` (View Candidates) to see entrance sign missions for each place and missions based on facilities, waterways, and bus stop numbers verified on site. The same places, order, and seed produce the same candidates in the same order. Changing the seed changes only their order.
3. Each candidate shows the mission text, template, feature value and verification status, time limit, and the file it came from. Features awaiting on-site verification, features that differ from what was found on site, and features missing on site appear under `후보에서 뺀 특징` (Features Excluded from Candidates) with the reason for exclusion. A feature appears as a candidate once the place manager marks it as matching in [Verify Place Features](#15-verify-place-features).
4. Select `미션으로 넣기` (Add as Mission) on the candidate to add it to the mission list above as `미션 N · 규칙 후보` (Mission N · Rule-Based Candidate). You can change the entrance where the photo is taken and the time limit. After selecting `초안 저장` (Save Draft), follow [6. Preview, Publish, and Stop New Issuance](#6-preview-publish-and-stop-new-issuance) to preview and publish the course.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Candidates after selecting a bus stop and a bridge, showing a bus stop number mission and two files](../evidence/operator-guide/61-rule-candidates-phone.jpg) | ![Candidates after selecting a bus stop and a bridge](../evidence/operator-guide/61-rule-candidates-desktop.jpg) |
| ![Draft with two candidates added, showing mission 2 as a rule-based candidate](../evidence/operator-guide/62-rule-added-phone.jpg) | ![Draft with two candidates added, showing mission 2 as a rule-based candidate](../evidence/operator-guide/62-rule-added-desktop.jpg) |

## 19. Place Features Changed by a New Version

The place manager handles this. Place features such as bus stop sign numbers, waterways under bridges, and park facilities record the imported file and the original ID. When you upload a new file for the same dataset, the version screen compares the source rows with those in the previous version and lists changed features under `장소 특징에 미치는 영향 N개` (N Changes Affecting Place Features). [Rules](SOURCE-PIPELINE-CANON.en.md#place-features-affected-by-a-new-version)

1. For each feature, the version screen shows the place, feature type and value, what changed, current verification status, and `이 값을 미션에 쓰는 열린 코스` (Open Courses with Missions Using This Value). Each feature shows one or more of these changes: `번호 38297 → 99297` (Number 38297 → 99297, the bus stop number changed), `원본 번호 bridge/1 → bridge/2` (Original ID bridge/1 → bridge/2, a new ID for the same name and location), `새 판본에 없음(…)` (Missing from New Version (…)), `이름 A → B` (Name A → B), `위치 30m 이동` (Location Moved 30m, a move of more than 15m), or `시설 목록에서 정자 빠짐` (Pavilion Removed from Facility List).
2. Select the features to check again on site, enter a `사유` (Reason), and select `고른 특징 현장 확인 전으로 돌리기` (Reset Selected Features to Awaiting On-Site Verification). All features are selected by default. If another staff member verified a selected feature after you opened the screen, the system leaves all features as they are and shows `고른 특징 가운데 먼저 바뀐 것이 있습니다.` (Some selected features have already changed.) Refresh the screen and select them again.
3. The features you reset show `현장 확인 전으로 돌림 · 시각 · 담당` (Reset to Awaiting On-Site Verification · Time · Staff Member). The questions reappear for that course in [On-Site Verification Tasks](#15-verify-place-features), with the change shown below each question, for example `새 판본 2026-12-01: 번호 38297 → 99297` (New Version 2026-12-01: Number 38297 → 99297). On site, save the result again as `맞음` (Matches), `다름` (Differs), or `현장에 없음` (Missing On Site). If the sign has a new number, enter it under `다름` (Differs), then add it using `특징 더하기` (Add Feature) on the place screen.
4. [Rule-Based Mission Candidates](#18-generate-mission-candidates-from-rules) excludes reset features as `현장 확인 전` (Awaiting On-Site Verification) until you save them again as `맞음` (Matches). The reset leaves published courses and issued missions intact, so tell the publisher which courses appear under `이 값을 미션에 쓰는 열린 코스` (Open Courses with Missions Using This Value) so they can decide whether to [stop new issuance](#6-preview-publish-and-stop-new-issuance).

In `변경·접속 기록` (Change and Access Record), the super administrator can open `장소 특징 현장 확인` (On-Site Verification of Place Features) to see `현장 확인 전으로 돌림 · 이전 상태 …` (Reset to Awaiting On-Site Verification · Previous Status …), along with what changed and the reason.

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Bus stop file that replaced 38297 with 99297, showing the missing row, the new original ID at the same location, and the public place marked as changed](../evidence/operator-guide/73-bus-stop-new-edition-phone.jpg) | ![Bus stop file that replaced 38297 with 99297, showing the missing row, the new original ID at the same location, and the public place marked as changed](../evidence/operator-guide/73-bus-stop-new-edition-desktop.jpg) |
| ![Changes affecting place features, showing number 38297 → 99297, on-site verification, and the open course Gyeongan-dong Walk with a mission that uses this value](../evidence/operator-guide/74-feature-changes-phone.jpg) | ![Changes affecting place features, showing number 38297 → 99297, on-site verification, and the open course Gyeongan-dong Walk with a mission that uses this value](../evidence/operator-guide/74-feature-changes-desktop.jpg) |
| ![After resetting to awaiting on-site verification, showing the data-only status, reset time, and staff member](../evidence/operator-guide/75-feature-rechecked-phone.jpg) | ![After resetting to awaiting on-site verification, showing the data-only status, reset time, and staff member](../evidence/operator-guide/75-feature-rechecked-desktop.jpg) |
| ![New version 2026-12-01, showing number 38297 → 99297 below the question in On-Site Verification Tasks](../evidence/operator-guide/76-field-recheck-phone.jpg) | ![New version 2026-12-01, showing number 38297 → 99297 below the question in On-Site Verification Tasks](../evidence/operator-guide/76-field-recheck-desktop.jpg) |
| ![Version of the bridge file that renumbered Ssangnyeong Bridge, showing original ID bridge/4 → bridge/90000004 and Gyeongancheon Stream flowing alongside](../evidence/operator-guide/77-bridge-renumbered-phone.jpg) | ![Version of the bridge file that renumbered Ssangnyeong Bridge, showing original ID bridge/4 → bridge/90000004 and Gyeongancheon Stream flowing alongside](../evidence/operator-guide/77-bridge-renumbered-desktop.jpg) |
| ![Place feature entry in the record showing the reset to awaiting on-site verification, the previous status of on-site verified, and the reason](../evidence/operator-guide/78-audit-recheck-phone.jpg) | ![Place feature entry in the record showing the reset to awaiting on-site verification, the previous status of on-site verified, and the reason](../evidence/operator-guide/78-audit-recheck-desktop.jpg) |

Screenshots 71·72 were taken on 2026-12-06 and 73~78 on 2026-12-07, using a disposable DB and a local app with 21 registered courses and 69 features. The place manager used `파일 올리기` (Upload File) to upload, in order, a CSV excerpt from the actual 2026-11-09 bus stop file (SHA-256 `22ee6f847f0a…`), a copy with `38297` changed to `99297` and the data collection date changed to `2026-12-01` (`d14c7dc46789…`), the actual 2025-11-20 Gwangju bridge file (`09ad16bdbd3d…`), and a copy with the `FTR_IDN` for Ssangnyeong Bridge changed from 4 to 90000004 (`aafaf7e28161…`). Before uploading, the place manager had saved 38297 as matching on the on-site verification screen. The screenshots used Playwright Chromium at widths of 390px and 1280px. Horizontal overflow was 0px in all 16 screenshots.

## 20. Member Management

Super admins, quest publishers, and photo reviewers open `회원 관리` (Member Management) from the menu. Members are player accounts. The list includes anonymous accounts created through `참가하기` (Join) and accounts with a registered nickname. Operator accounts are excluded. Only super admins can suspend and reinstate members. [Rules](OPERATOR-SECURITY-CANON.en.md#member-management)

1. The list shows each member’s nickname (or `익명` (Anonymous) and the first 8 characters of the account ID if they have no nickname), signup method, signup date, last activity, number of courses joined, score (number of approved missions), and status. Enter text in `닉네임 또는 계정 ID 앞자리` (Nickname or account ID prefix), choose a `정렬` (Sort) option, and click `회원 찾기` (Find Members). The list shows 50 members per page. Click `다음 회원` (Next Members) to see the next page.
2. Click a nickname to open the member details. For each course, the page shows missions received, approved, and in progress, plus the last mission. It also shows the most recent 50 photos with their location, submission time, and review decision. For photo reviewers, each photo location links to the photo review screen. Passwords and recovery codes are never displayed.
3. A super admin enters a `정지 사유` (Suspension Reason) and clicks `이용 정지` (Suspend Account). This immediately ends the member’s session and blocks access to the game even if they sign in again. To reinstate the member, enter a `해제 사유` (Reinstatement Reason) and click `정지 해제` (Lift Suspension). Each suspension and reinstatement is recorded with its reason, time, and operator below the member details and under `회원 이용 정지` (Member Suspensions) in `변경·접속 기록` (Change and Access Records).

The dashboard’s `운영 현황` (Operations Overview) includes `새 회원` (New Members) counts for today and the last 7 days. Below the table, it shows the total number of members (excluding closed accounts) and the number who registered a nickname.

For super admins, the `AI 사용 기록` (AI Usage Records) link on the member details page opens that member’s [AI usage records](#21-ai-usage-records).

| Phone 390px | Desktop 1280px |
| --- | --- |
| ![Member list: named and anonymous accounts, signup method, signup date, last activity, courses joined, score, and status](../evidence/operator-guide/79-members-phone.jpg) | ![Member list: named and anonymous accounts, signup method, signup date, last activity, courses joined, score, and status](../evidence/operator-guide/79-members-desktop.jpg) |
| ![Member details: participation records, submitted photos, and suspension reason form](../evidence/operator-guide/80-member-phone.jpg) | ![Member details: participation records, submitted photos, and suspension reason form](../evidence/operator-guide/80-member-desktop.jpg) |
| ![Reinstatement form and suspension record after an account is suspended](../evidence/operator-guide/81-member-suspended-phone.jpg) | ![Reinstatement form and suspension record after an account is suspended](../evidence/operator-guide/81-member-suspended-desktop.jpg) |
| ![New member and total member counts in the Operations Overview](../evidence/operator-guide/82-home-members-phone.jpg) | ![New member and total member counts in the Operations Overview](../evidence/operator-guide/82-home-members-desktop.jpg) |

Screenshots 79~82 were taken on 2026-12-07 in the local app with a disposable database after creating three participants (a member who registered a nickname and submitted a photo, an anonymous member who only received a mission, and an anonymous member who only joined). When the super admin suspended the member with a nickname, the response status for that member’s My Records request changed from 200 to 401. After reinstatement, the suspension history had 2 entries. Location managers had no menu entry and got a 404 when they opened the URL. Horizontal overflow was 0px in all 8 screenshots (on phones, the member table scrolls horizontally within its own area).

## 21. AI Usage Records

A super admin opens `AI 사용 기록` (AI Usage Records) from the menu. It shows tool calls that participants made through AI apps such as Claude and ChatGPT (connected via MCP) or through the web AI chat, along with chat questions and answers. Conversations within AI apps never reach the server and are therefore absent. Records are deleted after 90 days. Participants can delete their own records from My Records. [Rules](USER-LLM-CANON.en.md#ai-usage-records)

1. Select a date range at the top using `최근 7일` (Last 7 Days), `최근 30일` (Last 30 Days), or `최근 90일` (Last 90 Days). The default is 30 days.
2. View counts of chat questions, conversations, tool calls, members who used AI, and questions from visitors who did not sign in.
3. `도구별` (By Tool) shows each tool’s call sources (AI app, web chat AI, or web chat button or card), plus counts of calls, denials, failures, and members. `미션 수락·사진 제출` (Mission Acceptance and Photo Submission) shows 50 calls that used AI to accept missions or submit photos.
4. Under `회원별` (By Member), click a nickname to see that member’s chat conversations and tool calls in batches of 100. `최근 채팅 대화` (Recent Chat Conversations) shows the questions, answers, tools called, cards displayed, and answer validation results.

## 22. Argos copy

Sign in as a super admin and open `콘텐츠 → 아르고스 문구` (Content → Argos copy, `/admin/argos-copy`) in the side menu. At the top, `티커` (Ticker) edits the news and radio messages in the ticker at the top of game mode, and `말풍선과 로그` (Speech bubbles and logs) edits [the text of speech bubbles, the left log, breach, and the debrief panel](#speech-bubbles-and-logs). [How the text appears in the game](design/BATTLE-CANON.en.md#argos-lines)

1. **Find.** Choose the genre, situation, or approval status, or type letters from the channel, body, or number.
2. **Edit.** Press an entry to open Korean, English, Japanese, and German side by side. The preview below changes as you edit the channel and body. Under each field you see `지금 글자 수 / 화면에 들어가는 글자 수` (current characters / characters that fit on the screen). If the text is too long, the screen says how many characters to cut and does not save. Below the body it also shows how many lines the text takes on the phone with the narrowest ticker, such as `휴대폰에서 3줄` (3 lines on a phone). Above four lines, it says how many times the game splits the text, such as `휴대폰에서 8줄입니다. 세 번에 나눠 나옵니다.` (8 lines on a phone. It appears in three parts.) The text is saved as it is and does not need to be shortened. Press `저장` (Save). If you open another entry or close this one without saving, the text stays in that tab. Open the same entry again and press `입력 복원` (Restore input) to bring it back. If someone else saved first, `먼저 저장된 글` (Text saved first) appears under your text. Check it and press `저장` (Save) again to make your text the new version.
3. **Add.** Press `새 문구` (New entry) and choose a situation. The source starts as `생성` (Generated). If the user supplied the original text, change it to `사용자 원문` (User original). An entry appears only in the languages where both the channel and the body are filled in. For battle situations, choose the `나라` (Country). When a jet dives, a jet is shot down, a helicopter is shot down, or a tank is driven over, only entries for the country where it happened appear. A new entry for these four situations is saved only with at least one country. Entries saved earlier without a country are marked `나라 없음 · 게임에 안 나옴` (No country · Not shown in the game) in the list.
4. **Turn off and delete.** Open an entry, clear `게임에 내보내기 켜기` (Publish to the game), and save. You can also select several in the list and press `끄기` (Turn off). `끄기` (Turn off) and `켜기` (Turn on) in the list turn the approved body off and on. A body that was edited and left as `대기` (Pending) stays pending until you press `승인` (Approve). `지우기` (Delete) removes an entry from the game. An entry you added also disappears from the list. Set `켜짐` (Enabled) to `지운 문구` (Deleted entries) to see it again.
5. **Approve.** A version whose approval status is `대기` (Pending) does not go to the game. Open the entry and save it as `승인` (Approved), or select it in the list and press `승인` (Approve). If there is an earlier approved text, the game keeps using it while the edited text is pending. See that text under `게임에 나가는 글` (Text in the game) in the list. To remove it from the game, press `끄기` (Turn off) or `지우기` (Delete).
6. **Go back.** Open an entry, choose a version under `고친 기록` (Edit history), and press `이 판본으로` (Use this version). For a built-in entry, `저장소 문구로` (Use the repository text) restores the first text even after it was deleted. To restore an entry that was added and then deleted, press `이 판본으로` (Use this version) on a version from before the deletion.
7. **Upload and download in bulk.** `JSON 내려받기` (Download JSON) or `CSV 내려받기` (Download CSV) downloads everything. Choose a file in the same format and press `올리기` (Upload). If even one line is wrong, nothing is saved and the wrong lines are shown. Uploaded entries without a `status` are `대기` (Pending).
8. **Publish.** Press `게임에 내보내기` (Publish to the game). The ticker and the speech bubbles and logs go out together. `내보낸 기록` (Publishing history) shows the order, time, person, and number of entries for the last 20 times. See who edited which entry under `아르고스 문구` (Argos copy) in [Change and Access Records](#10-change-and-access-records). People who open the map one minute or more after publishing receive the new text. A map that is already open receives it when it is refreshed.

### Speech bubbles and logs

`말풍선과 로그` (Speech bubbles and logs, `/admin/argos-copy/talk`) works like the ticker for finding, approving, going back, uploading and downloading, and publishing.

1. **Find.** Choose a group (places and regions, memories on the move, the left log, and so on) and a slot, or type letters. A speech bubble that appears with a ticker shows `함께 나오는 티커` (Ticker shown with it). Press it to go to that ticker. The ticker side has `함께 나오는 말풍선` (Speech bubble shown with it).
2. **Edit.** Press an entry to open the four languages side by side, line by line. Change the lines with `위로` (Up), `아래로` (Down), `줄 빼기` (Remove line), and `아래에 줄 더하기` (Add line below). The preview shows the speech bubble pages on a phone and on a tablet or computer. A long speech bubble is split into several pages. The left log, breach radio messages, titles, and names show the number of characters that fit, as the ticker does, and are not saved if they are too long.
3. **Line kinds.** `읽는 줄` (Read line) appears all at once, and `혼잣말` (Monologue) is typed one character at a time. For a conversation, write `사용자 말` (User line), `시스템 말` (System line), `이름 없는 말` (Unnamed line), and `다른 사람 말` (Another person's line) under `대화 제목` (Conversation title). A line that starts with `[` becomes the title of the speech bubble.
4. **Add.** Press `새 문구` (New entry) and choose a slot. You can add to memories on the move, answers to the name, revisits to Euljiro 3-ga, radio messages about reversed friend-or-foe identification, and repeating left logs. For slots that hold only one set, such as places and river crossings, open that entry and add lines.
5. **Delete.** Remove every line and save, or press `지우기` (Delete), and that slot shows no text. If only the speech bubble is deleted, the ticker for that slot appears alone.
6. **Fill-in slots.** In slots such as `{BRIDGE}`, the game inserts a bridge name and the like. If one is missing or its name is wrong, the entry is not saved and the screen says so, as in `독일어: 채워 넣는 자리 {BRIDGE} 빠짐` (German: fill-in slot {BRIDGE} missing).

### Ticker file format

JSON is an `items` array. A file with only the array is also accepted.

```json
{
  "items": [
    {
      "id": "c-tank-crush-001",
      "genre": "unit",
      "situation": "TANK_CRUSH",
      "channel": { "ko": "한국 · 수도군단", "en": "ROK · Capital Corps", "ja": "韓国 · 首都軍団", "de": "Südkorea · Hauptstadtkorps" },
      "text": { "ko": "아군 전차가 궤도 밑에 깔렸다—", "en": "Friendly tank under its tracks—", "ja": "味方戦車が履帯の下敷きに—", "de": "Eigener Panzer unter den Ketten—" }
    }
  ]
}
```

| Field | Value |
| --- | --- |
| `id` | For a new entry, lowercase English letters, digits, and `-_.`, starting with `c-`. If empty, the server makes one. An existing number edits that entry |
| `genre` | `news`, `unit` (combat team radio), or `place` (place radio). `뉴스` (news), `전투단 무전` (combat team radio), and `장소 무전` (place radio) are also accepted. If empty, it follows the situation |
| `situation` | Name of the situation. To add news at a new time, write `atSec` in `situation` and the seconds after the battle starts in the `atSec` field. The name of a timed news situation puts the entry in that time's group, where it is chosen along with the original news. `atSec` for [progress news](design/BATTLE-CANON.en.md#progress-news) is the time in seconds used when there is no route |
| `channel`, `text` | Channel and body for each language: `ko`, `en`, `ja`, `de` |
| `countries` | Countries for battle radio: `KOR`, `USA`, `JPN`, `CHN`, `RUS`, `GBR`, `FRA`, `GER`. Use an array in JSON and separate them with spaces in CSV. If empty, a repository entry keeps its repository countries and a new entry has no country. New entries for `TANK_CRUSH`, `AIR_STRIKE_INCOMING`, `AIR_KILL`, and `HELI_DOWN` must have one |
| `seconds`, `weight`, `priority`, `gap`, `once` | Play time, weight, priority, interval between plays, and play only once. If empty, the game's current behavior applies |
| `enabled` | `false` removes the entry from the game |
| `deleted` | `true` deletes the entry |
| `status` | `approved` or `pending` |
| `source` | `original` (user original) or `generated` (made text). A new entry uploaded without it is `generated`. Entries added to the repository appear as `generated` |

The first line of the CSV is `id,genre,situation,atSec,channel_ko,text_ko,glitch_ko,channel_en,text_en,glitch_en,channel_ja,text_ja,glitch_ja,channel_de,text_de,glitch_de,seconds,weight,priority,gap,once,countries,enabled,deleted,status,source`. You can include only the fields you need.

### Speech bubble and log file format

```json
{
  "items": [
    {
      "slot": "memory",
      "blocks": [
        { "kind": "line", "text": { "ko": "[무작위 기록]" } },
        { "kind": "talk", "text": { "ko": "대화 제목" } },
        { "kind": "user", "text": { "ko": "사용자 말" } },
        { "kind": "own", "text": { "ko": "> 혼잣말" } }
      ]
    }
  ]
}
```

| Field | Value |
| --- | --- |
| `id` | A new entry starts with `t-`. If empty, the server makes one. An existing number edits that entry |
| `slot` | Name of the slot. Check it in a downloaded file |
| `blocks` | Array of lines. If present, it replaces all lines. If absent, the lines stay as they are. `null` returns to the repository text |
| `kind` | `line` (read line), `own` (monologue), `talk` (conversation title), `user` (user line), `sys` (system line), `self` (unnamed line), `other` (another person's line), `radio` (radio) |
| `text`, `label` | Text and name for each language. `label` is the speaker for `other` and the channel for `radio` |
| `order` | Order of the answers to the name |
| `enabled`, `deleted`, `status` | Same as the ticker |

In CSV, each line is one row. Write the rows of an entry together and number them from 1 in `block`. Write `slot`, `order`, `enabled`, `deleted`, and `status` only in the first row.

## 23. Visit statistics

Sign in as a super admin and open **방문 통계** (`/admin/visits`) in the side menu. [How values are counted](OPERATOR-SECURITY-CANON.en.md#visit-statistics)

1. **Period.** Choose the last 7, 30 or 90 days. DAU, WAU and MAU always count back from today.
2. **Charts.** Point at or tap a line to see that day's values. On a keyboard, the left and right arrows change the day. The same numbers are in **날짜별 표**.
3. **Usage by mode.** A browser using both modes counts once in each mode and once overall. **재방문율** shows returns exactly 1, 7 and 30 days after first entry. A dash means there was no eligible sample.
4. **Entry and activity.** Review entry and estimated bounce rates, visible time, use of the 2D view, 3D view and armory buttons, and frame rates by device. These measures exclude records from before individual visits were tracked.
5. **Suspicious access.** See visits that look like bots or automation, and intervals that reached a request limit.

## 24. Game mode course

Sign in as a super admin and open **콘텐츠 → 게임모드 코스** (`/admin/argos-course`). [Allowed values](OPERATOR-SECURITY-CANON.en.md#map-course-settings)

1. **Start.** Choose the starting point, the route taken without input and the waiting time.
2. **Routes.** **↑** and **↓** change the order and **×** removes a place. A place added from **넣을 장소** goes in before Sillim-dong. The distance next to each route name runs from the chosen starting point to Sillim-dong. If the order flips, such as the short route becoming longer than the middle one, that route shows a notice. It can still be saved. Clear **게임에 공개** to hide a route from the game. **처음 길로 되돌리기** restores its original order.
3. **Make a course.** Press **코스 만들기**. A course with Euljiro 3-ga, Hongdae, Daeheung-dong and Sillim-dong appears below the three routes. Enter a name and add places. Open **다른 언어** for names in other languages; empty ones are shown in Korean. **코스 지우기** moves a course to **지운 코스**, and **되살리기** brings it back until you save. To delete the course taken without input, change that setting first.
4. **New places.** Press **장소 만들기** and enter a name. Type the latitude and longitude, or press **지도에서 고르기** and then a spot on the map. Choose the radius and how the tank visits it. The screen shows the distance to the nearest road for vehicles. The place then appears under **넣을 장소** in every course. The save button works once the map has measured every road. If two places do not connect, their names appear. Change or remove a place between them.
5. **Delete a place.** **지우기** names the courses the place will leave. It is deleted only after **이 장소 지우기**.
6. **Text for a new place.** After saving, open [Argos copy](#22-argos-copy), press **새 문구**, choose the slot or situation of the place, write the text and publish it. A place without text shows no speech bubble and no ticker.
7. **Waves.** For each difficulty, enter the tanks, armored vehicles, helicopters and jets of both groups, the simultaneous main attacks and the health.
8. **Save.** Wrong values show their reason in place. Games opened after saving use the new values within a minute.
9. **Go back.** Press **불러오기** on a version under **저장한 기록** and save it. The defaults can be loaded the same way.

## 25. Seoul tours

Sign in as a super admin and open **콘텐츠 → 서울 관광코스** (`/admin/tours`). Edit each tour's name, one-line introduction, visibility and start and end dates, change the order with **↑** and **↓**, and save. Empty dates mean no period. Open **다른 언어** to enter English, Japanese, and German names and introductions; empty ones are shown in Korean.

1. **Make a tour.** Press **코스 만들기** at the top. An empty tour appears first in the list and the **장소 더하기** panel opens. Enter a name and add at least two places. The district may be left empty.
2. **Add a place.** Open **장소** in the tour and press **장소 더하기**. Press the name of an existing place to add it. For a new place, enter its name, type the latitude and longitude or press **지도에서 고르기** and then a spot on the map, and press **장소 넣기**. The place is put on the nearest walking path, and the screen says how far it moved. A tour holds up to 12 places.
3. **Check the walk.** The map finds the walk between two newly joined places. The save button works once every walk is found. Press **지도에서 길 보기** to see it. The map tiles do not record land closed to the public. If the walk enters such land, add a place in between. If no walk is found, the names of the two places and the reason appear. Remove a place or change the order.
4. **Reorder and remove.** Open **장소**, change the order with **↑** and **↓**, and remove a place with **빼기**. The walking path on the map follows. **자치구 순서로** restores the original places and order of a repository tour.
5. **Delete and restore.** **지우기** moves a tour to **지운 코스** below. It leaves the map's list when you save. A repository tour can always be brought back with **되살리기**. To bring back a tour made here after saving, load an earlier version under **저장한 기록**.

## 26. Events and places

Sign in as a super admin and open **콘텐츠 → 행사와 명소** (`/admin/sights`). It lists every event and place on the Seoul map in exploration mode. Search by name or venue, and filter with **행사** (events), **명소** (places), **직접 넣음** (added), **고침** (edited), **숨김** (hidden) and **지난 행사** (past events).

- Edit: press a row, change the fields and press **저장** (Save). The collected value appears under each edited field. Korean alone is enough, and an empty language shows the Korean text.
- Hide: press a row, press **숨기기** and save. **다시 보이기** shows it again.
- Restore: press **모은 값으로 되돌리기** on an edited row and save.
- Add: press **행사 넣기** or **명소 넣기**, then enter the kind, the Korean name, and the latitude and longitude. An event also needs its start and end dates. **지우기** deletes an added entry.
- Return to an earlier version: press **불러오기** under **저장한 기록** and save.

Before saving, **되돌리기** at the bottom discards every unsaved value. Edits remain after the daily collection. Maps opened after a save show the change within a minute.

## Test Coverage

The December 6–7, 2026 screenshots used a local app and disposable database on a Mac mini, files from the Public Data Portal, and photos from a simulated camera. Screenshot 58 shows the participant site.

- Sign-in (username and password only, per the user’s instruction on 2026-12-06). In a disposable database, the [operator account test](../verification/check_operator_accounts.py) checks that `admin` without a password is refused (`401`, no session) → password command → sign-in → dashboard → sign-out → successful sign-in with the same password and rejection of a different password. It also checks when the password command is rejected, rejection of a new browser after incorrect passwords and sign-in from a browser that has signed in before, and denial of access to the participant API and participant registration for operator accounts. The same file checks that migration 055 transfers roles and backfills `admin`.
- Screenshots 01 and 03~05 were taken on 2026-12-07 with a fresh disposable database. `admin` created 6 operator accounts for different roles in the CMS and took screenshot 04.
- The 49 screenshots from section 3 onward were taken on 2026-12-06 in the local app with a disposable database while signed in as operators with different roles. The publisher registered a program. The location manager uploaded the standard park file and the Gwangju park file, then made three parks public whose locations matched within 15m across the two datasets. The editor used those three parks to create a draft and fixed the issues flagged under `보완할 것 2개` (2 Items to Fix) for a location closed to new mission issuance and a duplicate mission. The publisher then previewed and published the draft. A photo reviewer approved a photo that a participant submitted from 164m away from the designated photo spot. Screenshot 32 came from a run before the sign-in method changed, after a save failed because authentication had expired. The same screen now appears when permissions change, versions conflict, or the connection drops. The invitation code in screenshot 56 was canceled by calling the operator API directly because the browser proxy used for screenshots could not forward the DELETE request body.
- Screenshots 34·52·60~62·69·33·73~78 were retaken on 2026-12-07 with a fresh disposable database. On the field verification screen, the location manager marked stops 38914·38297 and the stream at Ssangnyeong Bridge as matches. The manager then uploaded the 2026-11-09 bus stop file, a copy with 38297 changed to 99297, the Gwangju bridge file, and a copy with the Ssangnyeong Bridge number changed. The two AI app drafts were saved using `save_draft` through the operator MCP. To show the second connection as expired, its approval timestamp was set to 13 hours earlier in the database. The three scheduled job run records and the photo that failed validation four times were created directly in the database.
- All screenshots used Playwright Chromium at 390px (2×) and 1280px. Horizontal overflow was 0px in every screenshot.
- Within `npm run check:web`, the [role-based checks](../verification/check_operator_roles.py) verify access grants and denials for operator screens and APIs by role, Today’s Tasks, the Operations Overview, Change and Access Records, and session expiration after 12 hours. The [acceptance test](../verification/check_cms_acceptance.py) checks the 11 steps from initial setup through operational verification. The [CMS Delivery Checklist](DELIVERY-CHECKLIST-CMS.en.md) describes how to verify each feature and what to do when handing over operations.
- Testing in a browser on a physical phone is still pending.
