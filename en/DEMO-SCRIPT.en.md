# LocationQuest Customer Demo Walkthrough

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../DEMO-SCRIPT.md)

[Guide](CANONICAL.en.md#document-tiers) · [PRD](PRD.en.md) · [Operator Guide](OPERATOR-GUIDE.en.md) · [Demo Record Script](../scripts/demo-data.mjs)

Show the participant interface on one phone and the operations CMS on one laptop within 10 minutes. The demo URL is `https://locationquest.rainmaker8492.workers.dev` and opens without a login. The operations CMS is a separate admin site. Append `/admin/login` to the demo URL and sign in with an operator ID and password. The demo venue is more than 15m from the photo spot, so the photo goes to an operator for review. Once the operator approves it on the laptop, the points appear on the phone. The screenshots below were taken in the same order on 2026-12-06 using a disposable database and a local app on a Mac mini. The operations screens (08 operations dashboard, 09 photo review, 13 operations report) were captured again that day on the version that separates operator accounts from participant accounts. The operator signed in at `/admin/login` with the Photo Reviewer and Quest Publisher roles. The participant location is Seoul City Hall (30.5km from the photo spot), and the camera uses Chromium test footage.

## By the Day Before

| Task | Who | What to Check |
| --- | --- | --- |
| Operator account | Presenter, user | Steps 1~4 in [Initial Setup in the Operator Guide](OPERATOR-GUIDE.en.md#initial-setup). The password the user enters when first signing in as `admin` at `/admin/login` becomes the account password. If the user sets it in advance with the password command, they use that password on the first sign-in. The `admin` user creates the presenter's account in `계정·권한` (Accounts and Permissions) with the Photo Reviewer and Quest Publisher roles. |
| Add demo records | Coordinator | Run `seed --apply` from [Add and Delete Demo Records](#adding-and-removing-demo-records). Check that `after` in the output shows 5 participants and 32 missions. Add the records at least 30 minutes before the demo, because visitors who are signed out see the same rankings for 30 minutes. The records appear immediately on phones that have joined. |
| Operations dashboard | Presenter | Sign in on the laptop and open the dashboard. Check that `마지막 보관 정리가 실패했습니다.` (The last retention cleanup failed.) is absent. If it appears, open `예약 작업` (Scheduled Jobs) and check the error code for the last run. |
| Rehearsal on a physical device | Presenter | Spend 30 minutes following the [Physical Device Rehearsal Steps](DEVICE-REHEARSAL.en.md) on the demo phone. Check camera permissions, 3D map render time, location accuracy, the screen reader, and text size. Send the results. |
| Rehearsal | Presenter | Go through 1~8 below once in a private window on the phone. When finished, delete the rehearsal records in that window via `내 기록` (My Records) → `저장된 내 정보` (My Saved Data) → `계정 지우기` (Delete Account). Start the actual demo with a new account in a different window or browser. |

## 10-Minute Walkthrough

| Time | Device | Screen | Action | What to Show |
| --- | --- | --- | --- | --- |
| 0:00 | Phone | Home | Open `https://locationquest.rainmaker8492.workers.dev`. | First-time visitors see `경안천 한 바퀴` (Gyeongancheon Stream Loop) first, with 8 photo spots, 2.1km, 50 minutes, and the difficulty level. |
| 1:00 | Phone | Other Courses | Scroll down and tap the region map, `가까운 순` (Nearest First), and `쉬운 순` (Easiest First). Scroll back up and tap `참가하기` (Join) on `경안천 한 바퀴` (Gyeongancheon Stream Loop). When prompted to sign up or sign in, select `회원가입` (Sign Up), enter a nickname, and enter the password twice. Tap `닫기` (Close) to dismiss the recovery code at the top of the course screen, then tap `참가하기` (Join) again. | Choose from 17 courses in Gwangju by region and distance. Sign-up has only two fields, nickname and password. You can also join without signing up by tapping `가입하지 않고 시작` (Start Without Signing Up) below the sign-up prompt. |
| 2:00 | Phone | Course | Show the first photo spot, `광주종합터미널` (Gwangju Bus Terminal), and `코스 순위` (Course Rankings). Tap `미션 수락` (Accept Mission). | The spot is 30.5km from the current location, so the app recommends `길 찾기` (Get Directions) first. The rankings show 5 demo participants. Accepting the mission starts a 13-minute timer. |
| 3:00 | Phone | Mission | `카메라 열기` (Open Camera) → `사진 찍기` (Take Photo) → `사진 제출` (Submit Photo). | The mission instructions remain at the top of the camera screen. Since the phone is more than 15m from the spot, `사진 심사 중` (Photo Under Review) appears. You can accept the next mission while review is pending. |
| 4:30 | Laptop | Operations Dashboard | Enter the operator ID and password at `https://locationquest.rainmaker8492.workers.dev/admin/login`. The side menu and dashboard open. | `심사할 사진` (Photos to Review) under `오늘 할 일` (Today's Tasks), and counts for missions issued, photos received, and photos approved for today and the past 7 days |
| 5:30 | Laptop | Photo Review | Select `심사할 사진` (Photos to Review) → `자세히 보기` (View Details) for the photo just submitted → enter the reason and select `판정 저장` (Save Decision). | Check the distance to the photo spot, location accuracy, and EXIF status, then approve the photo, request a retake, or mark the mission as failed. |
| 6:30 | Phone | Result | Tap `심사 결과 다시 확인` (Check Review Result Again) on the mission screen. | `미션 성공` (Mission Complete), a one-line verified fact about the location and its source, `+10점` (+10 points), and the new rank |
| 7:30 | Phone | Rankings | Tap `순위` (Rankings) at the top. | The rankings are ordered by the number of places found. A presenter who signed up appears by nickname. If the presenter started without signing up, the app masks their identity as `참가자 XXXX` (Participant XXXX). |
| 8:00 | Phone | 3D Map | Tap `3D 지도에서 보기` (View on 3D Map) on the course screen. | Buildings and photo spots around Gyeongancheon Stream appear with lighting based on the current time in Gwangju. If it's night, switch to `아침` (Morning). |
| 9:00 | Laptop | Operations Report | From the menu, select `보고서` (Reports) → the `경안천 한 바퀴` (Gyeongancheon Stream Loop) program → `보고서 보기` (View Report). | Participant count, photos received, automatic and operator approvals, and issuance and approval counts by course and location. `CSV 내려받기` (Download CSV) |

| Step | Phone 390px | Desktop 1280px |
| --- | --- | --- |
| Home | ![Gyeongancheon Stream Loop course map and Join button on the home screen](../evidence/demo/01-home-phone.jpg) | ![Gyeongancheon Stream Loop course map and Join button on the home screen](../evidence/demo/01-home-desktop.jpg) |
| Other Courses | ![Other courses sorted nearest first](../evidence/demo/02-courses-phone.jpg) | ![Other courses sorted nearest first](../evidence/demo/02-courses-desktop.jpg) |
| Course | ![30.5km to Gwangju Bus Terminal, with Get Directions and Accept Mission](../evidence/demo/03-course-phone.jpg) | ![30.5km to Gwangju Bus Terminal, with Get Directions and Accept Mission](../evidence/demo/03-course-desktop.jpg) |
| Course Rankings | ![Course rankings for 5 demo participants](../evidence/demo/04-course-ranking-phone.jpg) | ![Course rankings for 5 demo participants](../evidence/demo/04-course-ranking-desktop.jpg) |
| Accept Mission | ![13:00 remaining and the Open Camera button](../evidence/demo/05-mission-phone.jpg) | ![13:00 remaining and the Open Camera button](../evidence/demo/05-mission-desktop.jpg) |
| Submit Photo | ![Captured photo and Submit Photo button](../evidence/demo/06-photo-phone.jpg) | ![Captured photo and Submit Photo button](../evidence/demo/06-photo-desktop.jpg) |
| Submission Received | ![Photo Under Review and View Next Mission](../evidence/demo/07-sent-phone.jpg) | ![Photo Under Review and View Next Mission](../evidence/demo/07-sent-desktop.jpg) |
| Operations Dashboard | ![Photos to Review under Today's Tasks, and operations status](../evidence/demo/08-admin-home-phone.jpg) | ![Photos to Review under Today's Tasks, and operations status](../evidence/demo/08-admin-home-desktop.jpg) |
| Photo Review | ![30518m from the photo spot, with the decision and reason](../evidence/demo/09-review-phone.jpg) | ![30518m from the photo spot, with the decision and reason](../evidence/demo/09-review-desktop.jpg) |
| Result | ![Mission Complete, a fact about the location and its source, and +10 points](../evidence/demo/10-result-phone.jpg) | ![Mission Complete, a fact about the location and its source, and +10 points](../evidence/demo/10-result-desktop.jpg) |
| Rankings | ![Rankings for the demo participants and the presenter](../evidence/demo/11-ranking-phone.jpg) | ![Rankings for the demo participants and the presenter](../evidence/demo/11-ranking-desktop.jpg) |
| 3D Map | ![3D map of the area around Gyeongancheon Stream with nighttime lighting and photo spots](../evidence/demo/12-map3d-phone.jpg) | ![3D map of the area around Gyeongancheon Stream with nighttime lighting and photo spots](../evidence/demo/12-map3d-desktop.jpg) |
| Operations Report | ![Operations report for Gyeongancheon Stream Loop](../evidence/demo/13-report-phone.jpg) | ![Operations report for Gyeongancheon Stream Loop](../evidence/demo/13-report-desktop.jpg) |

- The screenshots were taken on a fresh disposable database seeded with only the demo records, with the phone walkthrough first and the desktop walkthrough second. As a result, the desktop rankings include the participant from the phone walkthrough (`참가자 1B32` (Participant 1B32)), and the desktop photo review shows `이 프로그램의 이전 제출에 같은 사진 파일이 있습니다.` (An earlier submission for this program contains the same photo file.) because the test camera produced the same frame in both walkthroughs.
- The 3D map uses nighttime lighting because the screenshot was taken before 6 a.m. Gwangju time. With software rendering in headless Chromium, only some of the surrounding map tiles had rendered 15 seconds after opening the map. Most of the screen had rendered after 30 seconds. Measure the render time on the demo phone during the [Physical Device Rehearsal](DEVICE-REHEARSAL.en.md#011-3d-map-rendering-time).
- The home screen, course entry, mission acceptance, photo capture, photo submission, rankings, and 3D map were also opened in Playwright WebKit with the iPhone 15 configuration. This engine has no test camera, so a drawing was used as the camera feed. Check camera permissions and photo capture on a real iPhone during the [Physical Device Rehearsal](DEVICE-REHEARSAL.en.md#006-join-and-take-the-first-photo).

## What to know

- The server automatically approves photos taken within 15m of the photo spot. The demo venue is more than 15m away, so the photo goes to an operator for review. This lets you demonstrate the photo review next.
- Accepting a mission starts its time limit (13 minutes for Gwangju Bus Terminal). If you miss the photo submission deadline, the mission times out and you can accept it one more time.
- The super admin's operations home screen displays `처리방침과 위치 약관이 닫혀 있어 참가자에게 위치 이용 동의를 묻지 않습니다. 일반 공개 전에 법률 검토를 마치고 운영 점검의 사업자 정보와 약관 공개를 채우세요.` (The privacy policy and location terms are disabled, so participants are not asked to consent to location use. Before launching publicly, complete the legal review and fill out the Business Information and Terms Publication sections of the Operations Checklist.) Until the server environment contains all six business details and the `LOCATIONQUEST_LEGAL_PAGES=on` setting, the privacy policy, location terms, and consent screen stay disabled, and the app checks participants' locations without asking for consent. [User tasks](PRIVACY-CANON.en.md#what-the-user-needs-to-do)
- Demo participant records contain no photo files. They appear only in the overall rankings, course rankings, operations dashboard, and reports. They do not appear in the photo review queue or the list of completed reviews. Use a photo submitted during the demo to show how photo review works.

## Adding and removing demo records

[`scripts/demo-data.mjs`](../scripts/demo-data.mjs) adds progress records for 5 simulated participants so the rankings and reports have data even when the production database is empty. The same script can remove all those records.

| Data added | Value |
| --- | --- |
| Participants | Nicknames `시연 참가자 1` (Demo Participant 1) through `시연 참가자 5` (Demo Participant 5). No names, contact details, or coordinates. All five accounts use the same password, set with `password`, to sign in at `/login`. Until you set it, the stored value matches no password. Running `seed` again preserves the password you set. |
| Courses | The current versions of the public courses `경안천 한 바퀴` (Gyeongancheon Stream Loop), `경안동 걷기` (Gyeongan-dong Walk), and `남한산성 성문 걷기` (Namhansanseong Gate Walk). The script finds them by name. |
| Records | 32 missions automatically approved by the server (within 15m), along with their scores. The records span from 5 days ago to 20 minutes ago today. The participants found 12, 9, 5, 4, and 2 locations. Demo Participant 1 found all 8 locations on `경안천 한 바퀴` (Gyeongancheon Stream Loop). |
| Identifiers | The `시연 참가자` (Demo Participant) nickname prefix and account and mission IDs derived from fixed strings. `remove` deletes only the accounts with these IDs and their associated records. |

The script adds demo records to the public courses. The course map, distance and duration, neighborhood stamps, and photo spots on the 3D map are tied to the course name. Creating a separate program with a different name would leave its course card showing only `장소 8곳` (8 locations), with no map.

Run the script with a database owner connection. When the coordinator runs it on their Mac using `vercel env run -e production`, the [owner connection module](../scripts/owner-connection.mjs) selects the direct owner connection supplied by the Neon integration. If the connection uses the web runtime role (`lq_web`), the script stops with `…은 DB 소유자가 아닙니다.` (… is not the database owner.) and writes nothing. Without `--apply`, the script performs the same operations, rolls them back, and shows only the resulting counts. Run the commands from the directory linked to the Vercel project after `npm ci` completes.

```sh
vercel env run -e production -- node scripts/demo-data.mjs                 # Count existing demo records
vercel env run -e production -- node scripts/demo-data.mjs seed            # Preview
vercel env run -e production -- node scripts/demo-data.mjs seed --apply    # Add records
vercel env run -e production -- node scripts/demo-data.mjs remove --apply  # Remove records
vercel env run -e production -- node scripts/demo-data.mjs password        # Set the login password for all five accounts (enter it twice with input hidden; saves immediately)
```

- For a local or disposable database, use `DATABASE_URL=<소유자 연결> node scripts/demo-data.mjs …` the same way.
- `password` prompts twice with input hidden and accepts no password argument. The password must be 1–100 characters long. The command keeps it out of output and logs. For testing, `--stdin` reads two lines from standard input.
- The output is a single line of JSON. It omits the connection URL. Use `from` (the name of the variable that supplied the connection), `user`, and `database` to check which database the script connected to. Check the results in the `participants`, `missions`, and `approved` fields under `before` and `after`. After adding the records, the counts are `5`, `32`, and `32`. After removing them, all three counts are `0`, `0`, and `0`.
- If demo records already exist, `seed` deletes them and recreates them relative to the current time. Run it again on the morning of the demo to populate the `오늘` (Today) counts on the operations dashboard.
- When the demo ends, remove the records with `remove --apply`. The script leaves the account and photos the presenter created on the site during the demo. The presenter deletes them through `내 기록` (My Records) → `저장된 내 정보` (My Stored Information) → `계정 지우기` (Delete Account).

Results verified on a disposable PostgreSQL database on 2026-12-06:

- The preview (`seed`) counted 5 participants and 32 missions, then rolled back. Every table had the same row count and content hash as before.
- After `seed --apply` followed by `remove --apply`, all 62 tables had the same row counts and content hashes as before seeding. Running `seed --apply` twice still left 32 mission records.
- With a web runtime role connection, `seed --apply` stopped before writing any data.
- After seeding, the participant view showed course ranking counts of 8, 6, 5, 2, and 1 locations and overall ranking counts of 12, 9, 5, 4, and 2 locations.
- The [full test](../verification/check_demo_data.py) repeats these checks on every deployment.
