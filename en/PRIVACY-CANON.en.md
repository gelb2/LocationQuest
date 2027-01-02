# Personal and Location Information Canonical Spec

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../PRIVACY-CANON.md)

[Canonical Spec](CANONICAL.en.md#document-tiers) · [PRD LQ-09](PRD.en.md#first-trial-scope)

Enter the provider details and terms effective date before publishing the privacy policy and location terms. Keep participant data and photos for the periods specified below. The legal references and guidance were consulted on December 5, 2026, through the National Law Information Center, the Broadcasting, Media and Communications Commission, and the Personal Information Protection Commission.

## What the User Needs to Do

1. **Get a legal review of the [draft](PRIVACY-TERMS-DRAFT.en.md), set the six public provider details and `LOCATIONQUEST_LEGAL_PAGES=on` in the worker ([secrets](INFRASTRUCTURE-MIGRATION-CANON.en.md#cloudflare-worker)).** If the setting is anything other than `on` or any provider detail is blank, the privacy policy, location terms, links to both documents, and consent screen are hidden, and the app checks location without consent. The super admin dashboard and operations check screen report this state. On 2026-12-06, `/privacy` and `/location-terms` returned 404 at the production URL, and the home page had no links to either document.

| Environment Variable | Value |
| --- | --- |
| `LOCATIONQUEST_PROVIDER_NAME` | Business name |
| `LOCATIONQUEST_PROVIDER_ADDRESS` | Address |
| `LOCATIONQUEST_PROVIDER_PHONE` | Phone number |
| `LOCATIONQUEST_PROVIDER_EMAIL` | Email address |
| `LOCATIONQUEST_PRIVACY_OFFICER` | Names of the privacy officer and location information officer |
| `LOCATIONQUEST_TERMS_DATE` | Effective date. Example: `2027년 1월 1일` |
| `LOCATIONQUEST_LEGAL_PAGES` | With `on`, publish both documents when all six values above are set. With `draft`, show both documents outside production deployments (`VERCEL_ENV=production`) and the worker, with a `법률 검토 전 초안` (Draft pending legal review) banner. Show blank values as `[사업자가 정함]` (To be set by the provider). Keep drafts out of search results, links, the consent screen, and the sitemap. If unset, keep both documents closed. |

[Publication Settings](../src/shared/server/provider.ts) · [Settings Test](../verification/check-legal-pages.mjs)

2. **File a report for the location-based services business.** A small business or one-person creative enterprise can start without filing. To continue for more than a month, file through the [Online Civil Petitions Center](https://www.emsit.go.kr/cp/cv/Cp1440000_0182_03Reg.do) within one month of starting. There is no fee. Submit a small business certificate or proof of one-person creative enterprise status, plus a description of the business. If neither category applies, [file a standard report](https://www.emsit.go.kr/cp/cv/Cp1440000_0182_01Reg.do) before starting. The answer to the first question below determines whether filing is required. [Location Information Act, Article 9-2](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제9조의2)
3. **Check the questions below with the [Location Information Support Center](https://www.lbsc.kr/) (02-588-0185).**

| Question | What Changes Based on the Answer |
| --- | --- |
| Participants are identified by random IDs without names, phone numbers, email addresses, or device IDs. Participants can choose to register a nickname, and they submit photos of signs at locations. Do the distance to the photo capture point and the time of capture count as personal location information in this case? | If no, filing is unnecessary. Page 59 of the [interpretive guide](https://www.kmcc.go.kr/download.do?fileSeq=53868) says that filing is unnecessary when users are identified only by random index values. It does not cover storing nicknames and photos together. |
| How do we file as a small business if we run the service for free without registering a business? | The Online Civil Petitions Center accepts applications from sole proprietors and corporations. Page 30 of the interpretive guide says the rule applies to both for-profit and nonprofit operations. |
| Can we avoid the filing requirement by calculating distance on the phone and sending the server only whether the participant is within 15m? | If yes, stop sending coordinates. |
| When a participant suggests a place and taps their current location to mark the entrance, does that count as collecting personal location information? | If yes, apply the same consent requirement to the place submission screen. |
| ChatGPT attaches approximate location information, including city, latitude, and longitude fields, to tool calls from connected AI apps. Does discarding it without reading it count as collecting personal location information? | If yes, require consent to the location terms for MCP connections or reject requests containing those values. |
| Is it sufficient to let children under 14 participate without consenting to location use? | If no, verify age when participants join. |

## Applicable Provisions

| Provision | Requirement | LocationQuest |
| --- | --- | --- |
| [Location Information Act, Article 15](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제15조)·[Article 19](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제19조) | State the required items in the terms and obtain consent before use. | Ask once before the camera first opens. The server first receives location when the participant submits a photo. The server discards location from anyone who has not consented. |
| [Article 16(2)](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제16조), [Safeguard Standards, Article 6](https://www.law.go.kr/행정규칙/위치정보의관리적·기술적보호조치기준) | Automatically record each use and retain the record for at least 6 months. | Record the time in `capture_sessions.located_at`. |
| [Article 23](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제23조), [Enforcement Decree, Article 26-2](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률시행령/제26조의2) | Delete the information once it has served its purpose. Retain it for up to 1 year even with separate consent. | Delete the distance and location accuracy for a photo 30 days after the decision. |
| [Article 24](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제24조) | Delete location information and usage records immediately when a person withdraws consent. Let people view their own records. | `저장된 내 정보` (My Stored Information) screen |
| [Article 25](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제25조) | For children under 14, obtain and verify consent from a legal representative. | Guide children under 14 to participate without using location. |
| [Article 12](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제12조)·[Article 21-2](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제21조의2) | Make the terms accessible from the home page and cover location information in the privacy policy. | Link to both documents at the bottom of every screen. |
| [Personal Information Protection Act, Article 15](https://www.law.go.kr/법령/개인정보보호법/제15조)·[Article 22](https://www.law.go.kr/법령/개인정보보호법/제22조) | Disclose which data is processed without consent and the basis for processing it. | Process participation data and photos without consent and state the basis in the privacy policy. |
| [Article 28-8](https://www.law.go.kr/법령/개인정보보호법/제28조의8) | For overseas storage, disclose the basis, the country, the recipient, and how to refuse. | List Cloudflare, and Neon in Singapore, in the privacy policy. |
| [Article 30](https://www.law.go.kr/법령/개인정보보호법/제30조) | Publish the privacy policy. | Follow the items in the [2026 drafting guidelines](https://www.pipc.go.kr/np/cop/bbs/selectBoardArticle.do?bbsId=BS217&mCode=D010030000&nttId=12018). |
| [Articles 35–38](https://www.law.go.kr/법령/개인정보보호법/제38조) | Make viewing records, deleting them, and withdrawing consent as easy as joining. | Let participants do these directly on screen without contacting the operator. |
| [Security Safeguard Standards, Article 8](https://www.law.go.kr/행정규칙/개인정보의안전성확보조치기준) | Retain operator access logs for at least 1 year. | Record the account, screen, IP address, and time in `operator_access`. |

Consent is separate from the submit button. The Personal Information Protection Commission's [Integrated Guide to Personal Information Processing](https://www.pipc.go.kr/np/cop/bbs/selectBoardArticle.do?bbsId=BS217&mCode=D010030000&nttId=11352) recognizes consent given by clicking on a website. It says to place the required information near the consent control so people know what they are agreeing to. It also describes a case in which treating a `확인` (Confirm) button as consent was unlawful.

## Stored Data

LocationQuest does not store participants' names, phone numbers, email addresses, dates of birth, or location coordinates. It stores AI chat questions exactly as participants write them. The app creates a new JPEG on the capture screen, so the photo contains no EXIF location data.

`정리 실행` (Run Cleanup) enforces retention limits after a photo submission, mission acceptance, operator sign-in, or AI app connection, up to once per hour per server. Since the hourly scheduled job was removed on 2026-12-12, cleanup has run only when there is activity. The next of these events triggers deletion of expired records. Operator sign-in and AI app connection also run it while the game is paused (2026-12-25). [Scheduled Job Record](OPERATOR-SECURITY-CANON.en.md#scheduled-job-records)

| Item | Storage Location | Purpose | Retention | How to Delete |
| --- | --- | --- | --- | --- |
| Random account ID, date joined | `accounts`, `program_participations` | Preserve mission history across visits. | Indefinitely | Deleting the account disconnects the records from the nickname and login. |
| Nickname, password hash, recovery code hash, login attempt count | `account_credentials` | Sign-up (`/signup`), login, resuming play on another device, and rankings | Until account deletion | Delete the account. |
| Social account ID | `accounts.sns_ids`, `participant_web_identities` | Social login. It has yet to be enabled in production. | Until account deletion | Delete the account. |
| Login token hash | `participant_web_sessions`, one cookie | Keep the participant signed in. | 90 days from the most recent mission acceptance | Log out, or let cleanup delete it automatically. |
| Location check consent status and timestamp | `accounts` | Verify consent. | Until account deletion | Delete the account. |
| Distance to the photo capture point, location accuracy | `capture_sessions` | Apply the 15m threshold, check travel time, and review decisions. | 30 days after the decision | Delete the photo, withdraw consent, or let cleanup delete the data automatically. |
| Time of the location check | `capture_sessions.located_at` | Record location use. | 6 months | Withdraw consent, or let cleanup delete it automatically. |
| Assigned missions, start times, deadlines, submission times, decisions, scores, skipped places, and selected reasons | `quest_issues`, `quest_missed_attempts`, `quest_skips`, `quest_submissions`, `quest_reviews`, `quest_events`, `test_reward_*` | Game history and rankings | Indefinitely | Deleting the account removes the ability to identify whose records they are. Any active missions stop. |
| Participants who joined together through a race link | `race_friends` | Show each participant how many places the others found and how long they took. | Until account deletion | Delete the account. |
| Original photos and previews | Private storage | Evaluate submissions and build the place catalog. | Until the participant deletes them | Delete the photo or the account. While the game is paused, open My Courses → My Stored Data to delete one photo at a time or delete all your photos and recorded distances. [Screen](../src/app/account/data/page.tsx) |
| AI app connection: app name, redirect URL, granted permissions, and connection, expiration, and revocation times | `mcp_clients`, `mcp_grants` | Let participants view and revoke app connections. | Rows are retained indefinitely. Deleting the account invalidates the connection's tokens. | Revoke the connection under AI Connections in My Records. |
| AI connection authorization codes, token hashes, and expiration times | `mcp_codes`, `mcp_tokens` | Verify connections. | Lifetimes follow the [authorization server](USER-LLM-CANON.en.md#authorization-server). Authorization deletes entries in batches of 100 once they have been expired for a day. | Revoke the connection or delete the account. |
| AI-generated personal course: selected places and their order, app name, request hash | `personal_courses`, `programs`, `course_runs` | Provide a course visible only to the individual participant. | Until account deletion | Deleting the account deletes the `personal_courses` row and stops new issuance. |
| Rejected or failed participant AI tool calls: tool, reason code, app, time | `mcp_tool_events` | Diagnose connection errors. | 1 year | Records have no account association. Operator MCP calls also record the operator account. |
| AI tool calls: origin (AI app, web chat AI, or web chat buttons and cards), account, connected app, conversation ID, argument summary (no location coordinates), result and code, time | `ai_tool_calls` | Diagnose connection errors, improve tools, and show AI usage records on the operations screen. | 90 days | Delete from AI Usage History, delete the account, or let cleanup delete the records automatically. [Where to open AI Usage History](USER-LLM-CANON.en.md#screens) |
| Web AI chat: conversation ID, account (absent when signed out), engine, question, answer, tools the engine called and their results, displayed cards, time | `ai_chat_turns` | Check answer accuracy, diagnose errors, and improve chat. | 90 days | Same as above. |
| Photo hash, size, format, and whether EXIF data is present | `evidence_files` | Detect reuse of the same file. | Indefinitely. The EXIF presence flag is deleted with the photo. | None |
| Unsubmitted photos | Private storage, `capture_sessions` | Recover from interrupted uploads. | One day | Automatically during cleanup. |
| Photos taken during phone checks | Private storage | Verify that photo storage and inspection work. | Until the check finishes | Automatically. |
| Error type, screen name, browser type, app version, count, and most recent time | `screen_failures`, in the participant's browser before sending | Diagnose errors during play. | 30 days | Automatically during cleanup. Records have no account or IP address association. To limit reports, the server holds the network address in memory for up to one hour and does not store it with the error. |
| Request deduplication values | `quest_start_requests`, `capture_requests` | Prevent processing the same request twice. | Indefinitely | None |
| Suggested place and description | `place_submissions` | Review place information. | Indefinitely | None |
| IP address hash | `request_counts` | Block excessive requests. | Until the first cleanup after the usage window ends (maximum 1 hour) | Automatically during cleanup. |
| Hashes of random browser and visit IDs, date, map opens, modes entered, active time, 2D view, 3D view and armory button counts, frames, measured time, intervals over 25 ms, device type, browser family, source category and country | Existing `visit_days` and new `visit_pages` in the worker’s second object. Browser ID in `lq:visitor`, handoff in the one-time `lq:entry-pass` | [Measure visits and usage](OPERATOR-SECURITY-CANON.en.md#visit-statistics) | 90 days | Automatically as days pass. Clearing site data replaces the browser ID. No account link. |
| Operator ID, password hash, login attempt count, creator, and creation time | `operator_accounts` | Operator login. Operator accounts are separate from participant accounts and do not count toward participation, rankings, or stamps. An account without a password cannot sign in; the password command stores the first password as a hash. Accounts that enrolled an authenticator app before 2026-12-06 retain the app secret encrypted with a server key. The login flow does not use it. | Indefinitely | There is no account deletion feature. If a super admin revokes the role, the operator loses access to the admin screens. |
| Operator login token hash | `operator_sessions`, cookie `__Host-lq-admin` | Keeps operators signed in | 12 hours from login | Automatically on logout, password reset, or cleanup |
| Random ID and signature of a browser that has logged in | Cookie `__Host-lq-admin-browser` in the operator's browser. Never stored in the DB. | Counts login attempts separately from other people's wrong passwords | 180 days from the last login | Deleted automatically by the browser |
| Actor, target, reason, and timestamp for operator account creation, password commands, and permission transfers | `operator_account_audit` | Change audit | Indefinitely | None |
| Operator account, screen, access address, and timestamp | `operator_access` | Operator access record | 1 year | Automatically during cleanup |
| Operator account, type of login failure, access address hash, and timestamp | `operator_auth_failures` | Tracks failed operator logins | 1 year | Automatically when a new failure is recorded |
| Participant account, redeemed invite code, and timestamp | `program_invite_redemptions` | Checks for reuse of the same code and counts how many people used it | Same as the program participation record | The record is retained. Deleting the account leaves a participation record that cannot be linked to the participant. |
| Participant account, invalid invite code attempt count, and start time | `program_invite_failures` | Blocks code guessing | 1-hour window. The next failure triggers deletion of expired rows. | Automatic |
| Records of changes to operator permissions, places, and courses | `operator_role_audit`, `*_availability_audit` | Change audit | Indefinitely | None |
| Access time, screen, and browser | Cloudflare Worker logs | Error investigation | [Up to 7 days](https://developers.cloudflare.com/workers/observability/logs/workers-logs/) | Cloudflare deletes automatically |
| DB change history | Neon | Recovery | [Up to 30 days, 6 hours on the free plan](https://neon.com/docs/introduction/restore-window) | Neon deletes automatically |
| DB and photo backup files | Computer that ran the backup | Recovery | Period specified in [Backup and restore](INFRASTRUCTURE-MIGRATION-CANON.en.md#local-photo-backup-and-restore) | An operator deletes them. |

## Basis for keeping AI usage records

We store MCP tool calls and web AI chats as directed by the user on 2026-12-07. [AI usage records](USER-LLM-CANON.en.md#ai-usage-records) describes what the server receives and how it stores that information. The table below lists the provisions and settings that apply to these records.

| Item | Applicable provision | LocationQuest |
| --- | --- | --- |
| Basis for processing | [Personal Information Protection Act, Article 15(1)](https://www.law.go.kr/법령/개인정보보호법/제15조) | The system can generate answers without storing them, so providing missions (subparagraph 4) does not cover storage. We documented the legitimate interest (subparagraph 6) in investigating errors and checking answer quality, and let participants delete their records at any time. We added the question of whether separate consent is required to [Questions for legal review](PRIVACY-TERMS-DRAFT.en.md#questions-for-legal-review). |
| Required disclosures | [Article 30](https://www.law.go.kr/법령/개인정보보호법/제30조) | `/privacy` lists what we store (questions, answers, tools and the parameters passed to them, cards, and timestamps), why we store it, the 90-day retention period, and where to delete it. |
| Retention period | [Article 21](https://www.law.go.kr/법령/개인정보보호법/제21조) | The law sets no retention period, so we set it at 90 days to investigate errors and check answer quality. The cleanup job deletes expired records. |
| Deletion by the participant | [Article 36](https://www.law.go.kr/법령/개인정보보호법/제36조) | Clear AI Usage History deletes all questions, answers, and tool calls for that account. Open it from My Courses → My Stored Data while the game is paused, or from My History in the full game. Deleting the account also deletes those records. The system does not record who used chat while signed out, so those users cannot delete their chats themselves. The system deletes those chats after 90 days. |
| International transfer | [Article 28-8](https://www.law.go.kr/법령/개인정보보호법/제28조의8) | When the answer engine (Claude API) is enabled, it sends the question and prior conversation to Anthropic, PBC in the United States. `/privacy` lists Anthropic as a processor only when the engine is enabled. If we add an engine from another provider, we add an equivalent entry. |
| Policy on collecting names, phone numbers, and email addresses | [Stored items](#stored-data) above | The records table has no fields for names, phone numbers, or email addresses. The system stores anything participants type into a question verbatim. The 90-day cleanup and participant deletion also remove that content. |
| Location | [Location Information Act, Article 15](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제15조) | The system drops location keys from argument summaries. It does not read or store the approximate location (`openai/userLocation`) that ChatGPT attaches to tool calls. We added the question of whether receiving and discarding this information counts as collection to the [questions](#what-the-user-needs-to-do) below. |
| Operator access | [Standards for Measures to Ensure the Security of Personal Information, Article 8](https://www.law.go.kr/행정규칙/개인정보의안전성확보조치기준) | Only super admins can view questions and answers on the `AI 사용 기록` (AI usage records) screen. The system records each time they open the screen in `operator_access` for 1 year. |

## Screens that use location

On 2026-12-06, we checked where the code reads the phone’s location (`navigator.geolocation`) and traced the requests that send that value to the server.

| Screen | When it reads the phone’s location | What it sends to the server | What it stores |
| --- | --- | --- | --- |
| Course selection on the home screen | When location permission has already been granted or the user taps `가까운 순` (Nearest first) | Nothing. The browser calculates the distance to each course. | Nothing |
| Mission offer, active mission, and mission map | When displaying distance | Nothing. The accept request sends only the offer token. | Nothing |
| Camera and photo submission | When opening the camera | Latitude, longitude, and location accuracy in the photo submission request | For users who consent, the system stores the distance to the photo spot and the location accuracy for 30 days, and the verification time for 6 months. It discards the coordinates. It does not use the location of users who decline. Until the setting goes live, the system treats users as having consented without asking. |
| Place submission | When the user taps `현재 위치` (Current location) | The entrance location the user sets on the map | Retained indefinitely as a place suggestion |
| Phone check | When the user taps the location check | Nothing. The browser calculates which photo spot is closest. | The result message stays in that browser only |
| Game map | When the user turns on their location | Nothing | Nothing |
| Operator on-site verification | When taking a verification photo | Location | Distance to the photo spot. The system discards the coordinates ([LQ-07](PRD.en.md#first-trial-scope)). |

## Proposals for decision

| Proposal | Reason and impact |
| --- | --- |
| Delete photos from accounts with an expired login and no nickname. | The participant can no longer open or delete these photos. This requires changing [PRD LQ-03](PRD.en.md#first-trial-scope), which rules out automatic deletion of submitted photos. Existing rows and files will be deleted. |
| Delete distance values for photos from before migration 029. | Automatic deletion skips rows without a usage timestamp. This updates existing rows. |
| Display `질문과 답은 90일 보관하고 내 기록에서 지울 수 있습니다.` (We keep questions and answers for 90 days. You can delete them in My Records.) below the chat input. | People who have not opened the privacy policy see that their chats are stored before they type. This adds one line to the chat screen. |
| Display `도구 호출을 90일 기록합니다.` (We keep a record of tool calls for 90 days.) on the AI app connection screen. | Users see that tool calls are recorded before allowing the connection. This adds one line to the connection screen. |
| Delete the values used to detect duplicate requests for completed missions. | These values cannot identify a person. Existing rows will be deleted. |

The [draft](PRIVACY-TERMS-DRAFT.en.md) contains the wording of the privacy policy and location terms, the list of processors, and the questions for legal review.

[Server code](../src/features/own-data/web.server.ts) · [Consent screen](../src/entities/account/location-question.tsx) · [Migration 029](../db/migrations/029_own_data.sql) · [Test](../verification/check_own_data.py)
