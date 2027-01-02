# Draft Privacy Policy and Location-Based Services Terms of Use

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../PRIVACY-TERMS-DRAFT.md)

[Guide](CANONICAL.en.md#document-tiers) · [PRD LQ-09](PRD.en.md#first-trial-scope) · [Canonical Spec for Personal and Location Information](PRIVACY-CANON.en.md)

**Draft pending legal review.** We prepared this draft using the official materials below and checked the code to see what data is stored. Neither a lawyer nor the Location Information Support Center has reviewed it. `[사업자가 정함]` (To be determined by the operator) marks a value the operator must fill in. `[법률 검토]` (Legal review) marks a statement whose interpretation needs review.

[PRD LQ-09](PRD.en.md#first-trial-scope) · [Canonical Spec for Personal and Location Information](PRIVACY-CANON.en.md)

2026-12-06. The policy and terms follow the canonical spec tables for [stored data](PRIVACY-CANON.en.md#stored-data) and [screens that use location](PRIVACY-CANON.en.md#screens-that-use-location).

## Screens and Availability

| Screen | Path or Placement | Availability |
| --- | --- | --- |
| Privacy Policy | `/privacy` | All six operator details are set and `LOCATIONQUEST_LEGAL_PAGES=on` |
| Location-Based Services Terms of Use | `/location-terms` | Same |
| Links to both documents | At the bottom of every screen | Same |
| Consent to location verification | Once before the camera first opens. Participants can withdraw consent in `저장된 내 정보` (My Stored Information) | Same |
| Draft for review | `법률 검토 전 초안` (Draft Pending Legal Review) banner on `/privacy` and `/location-terms` | `LOCATIONQUEST_LEGAL_PAGES=draft` outside production. No search, links, sitemap, or consent screen |

See [User Tasks](PRIVACY-CANON.en.md#what-the-user-needs-to-do) for the setting names and values. The screens use the wording in the draft below. When the wording changes, update the [Privacy Policy screen](../src/app/privacy/page.tsx), the [Terms of Use screen](../src/app/location-terms/page.tsx), and this document together.

## Service Providers

| Recipient | Task | Information | Country | Contact |
| --- | --- | --- | --- | --- |
| Cloudflare, Inc. | Web hosting, photo storage (private R2 storage), visit statistics storage, and access logging | All information in the table above passes through Cloudflare, which also stores photos and visit statistics. Access logs are kept for up to 7 days | Photos and visit statistics are stored in the Asia-Pacific region. Cloudflare also processes web requests and access logs in the United States and other countries where it operates | privacyquestions@cloudflare.com |
| Databricks, Inc. (Neon) | Database hosting | Stored data excluding photo files. Up to 30 days of change history for recovery | Singapore | privacy@databricks.com |
| Anthropic, PBC | Generate AI chat replies (when the reply engine is enabled) | Questions and prior conversation. Anthropic deletes inputs and outputs within 30 days (content flagged for usage policy violations may be kept for up to 2 years, subject to legal requirements) | United States | privacy@anthropic.com |
| Social login provider | Verify logins | Social account ID | [To be determined by the operator] | [To be determined by the operator]. Social login is still disabled in production. |

The database uses Neon managed by Vercel. [Legal review] Confirm whether the contracting party is Vercel or Databricks. [Infrastructure Canonical Spec](INFRASTRUCTURE-MIGRATION-CANON.en.md#vercel-managed-neon)

When an AI app connected by a participant (such as Claude or ChatGPT) requests information, we send the information the participant authorized. The app is outside the operator’s service provider arrangements. [Legal review] Determine whether this counts as third-party disclosure and requires separate consent.

## Privacy Policy

[To be determined by the operator: business name] (the `사업자` (operator)) processes personal information in LocationQuest as described below. This policy takes effect on [To be determined by the operator: effective date].

### 1. Information We Process, Purposes, and Retention

We do not collect names, phone numbers, email addresses, dates of birth, or location coordinates. The app creates a new JPEG on the capture screen, so the photo contains no capture location in its EXIF metadata.

| Information | Purpose | Retention |
| --- | --- | --- |
| Server-generated account ID, participation date, assigned missions, photo submission timestamps, decisions and scores, skipped locations and reasons | Provide missions and display rankings | Until account deletion. After deletion, we keep only mission results that cannot identify the participant. |
| Account IDs of participants who joined through the same challenge link | Show each participant the others’ location counts and elapsed times | Until account deletion |
| Nickname, password and recovery code transformed so their original values cannot be recovered | Resume play on another device | Until account deletion |
| Account ID provided by the social login provider (when social login is enabled) | Social login | Until account deletion |
| Submitted photos and values used to detect identical files | Evaluate photos and maintain the location catalog | Photos are kept until the participant deletes them or deletes their account. The file comparison values are kept after deletion. |
| Distance to the photo location, location accuracy, and location verification timestamp | Determine whether the photo was taken within 15m | Distance and accuracy are kept for 30 days after the decision. The timestamp is kept for 6 months. Applies only to participants who consent to location verification. |
| Connected AI app name and callback URL, granted permissions, and connection and disconnection timestamps | Connect and disconnect AI apps | [Legal review] We currently keep these rows indefinitely. We store connection tokens in a form that cannot reveal their original values. They expire after 1 hour (30 days for refresh tokens). |
| Locations and their order in personal courses created with AI, and the name of the app that created them | Provide courses visible only to their creator | Until account deletion |
| Tool name, reason, app, and timestamp for rejected or failed AI tool calls | Diagnose connection errors | 1 year. We do not link these records to an account. |
| Name of the tool called by a connected AI app, arguments (excluding location coordinates), result, app name, and timestamp | Diagnose connection errors and improve tools | 90 days. We delete these records immediately when participants remove them from My Records or delete their account. |
| AI chat questions and replies, tools called by the AI and their arguments, cards shown, buttons pressed, card outcomes, and timestamps | Check reply accuracy, diagnose errors, and improve chat | 90 days. We delete these records immediately when participants remove them from My Records or delete their account. For chats used without signing in, we do not store who used them. |
| Reported location name, entrance location, and description | Review reported locations | Indefinitely. We keep the location information after account deletion. |
| One login cookie and its hash | Keep participants signed in | 90 days from the date the participant last received a mission |
| IP address transformed so its original value cannot be recovered | Block excessive requests | Until the next retention cleanup after the usage period ends (up to 1 hour) |
| Hashes of random browser and visit IDs, date, map opens, modes entered, active time, 2D view, 3D view and armory button counts, frames, measured time, intervals over 25 ms, device type, browser family, source category and country | Measure visits and usage | 90 days. We do not link these records to an account. |
| Error type, screen name, browser type, app version, and timestamp | Diagnose errors encountered during use | 30 days. We do not store who encountered the error. |
| Access timestamp, screen opened, IP address, and browser type | Diagnose errors | Cloudflare keeps these records for up to 7 days |
| Account that opened an admin screen, screen, IP address and timestamp, and failed admin login attempts | Log admin access | 1 year |

### 2. Basis for Processing

We obtain consent for location verification. We use rate limiting, access logs, AI tool call records, and AI chat records to operate the service securely and improve it (Personal Information Protection Act, Article 15(1)(6)). We use the remaining information to provide the missions participants request (Article 15(1)(4)). [Legal review] Determine whether Article 15(1)(4) covers participation in a free game and whether Article 15(1)(6) permits retention of AI chat records.

### 3. Deletion

A retention cleanup runs at most once per hour after a photo submission, mission acceptance, operator sign-in, or AI app connection and deletes information past its retention period. Deleted information cannot be restored. It disappears from database recovery history and backups within 30 days.

### 4. Publication and Disclosure

Rankings show a nickname or masked name and the number of locations found. Participants who join through the same challenge link can also see each other’s elapsed times. When a connected AI app requests information, we share what the participant authorized. This can include courses open to everyone, the counts of found, skipped, and remaining locations in courses the participant joined, and the current mission’s location and time limit. We make no other disclosures to other companies.

### 5. Outsourced Processing and Overseas Storage

We use the companies in the [Service Providers](#service-providers) table above to fulfill the contract (Personal Information Protection Act, Article 28-8(1)(3)). We send information over encrypted connections each time a participant uses the service and keep it for the periods listed in Section 1 above. Participants can delete their account to stop this processing. After deletion, they can no longer participate in missions.

### 6. Rights of Participants and Legal Representatives

- In `저장된 내 정보` (My Stored Information), view your stored information and location verification records, withdraw consent to location verification, or delete your account.
- In `내 기록` (My Records), delete photos, disconnect AI apps, and delete AI chat and tool call records.
- Use the contact details ([To be determined by the operator]) to request a correction or suspension of processing.
- We do not collect location information from children under 14. Legal representatives can use the contact details to request access to or deletion of a child’s information.

### 7. Cookies

We use one cookie to keep you signed in. You cannot participate if your browser blocks cookies.

### 8. Security Measures

- We transform passwords, recovery codes, and login and AI connection tokens before storing them so the original values cannot be recovered.
- We keep photos in private storage. Only the participant who submitted the photo and reviewers can open it.
- Operators sign in with separate operator accounts and can open only the screens their roles allow. We keep logs of access to operator screens for 1 year.
- The web server and the photo checker connect to the database with different permissions.

### 9. Data Protection Officer

- Data Protection Officer: [To be specified by the provider]
- Phone: [To be specified by the provider] · Email: [To be specified by the provider] · Address: [To be specified by the provider]

### 10. Remedies for Privacy Violations

Personal Information Dispute Mediation Committee 1833-6972, Personal Information Infringement Report Center 118.

### 11. Changes

If we make changes, we will post a notice at [Provider to specify: where to post the notice] [Provider to specify: number of days] days before the changes take effect.

## Location-Based Service Terms of Use

### Article 1. Service Provider

[Provider to specify: business name] · [Provider to specify: address] · [Provider to specify: phone] · [Provider to specify: email]
Location Information Manager: [To be specified by the provider]
Location-based service business filing: [Provider to specify: filing number, or the date operations began as a small business and the planned filing date]. The answer to the [question in the canonical spec](PRIVACY-CANON.en.md#what-the-user-needs-to-do) determines whether a filing is required.

### Article 2. Service and Fees

When you submit a photo, the browser obtains your phone’s location once and calculates the distance to the photo location. If you are within 15m, the server approves the photo. The service is free.

### Article 3. Consent

We ask for consent once, before you first open the camera. If you decline, you can still complete the same missions, and an operator reviews your photos.

### Article 4. Retention Purpose and Period

We do not store coordinates. We use distance and location accuracy to review decisions and identify photo submissions made far apart in a short time. We delete those values after 30 days. Under Article 16(2) of the Act on the Protection and Use of Location Information, we automatically record the time of each location check and the associated mission, and delete those records after 6 months.

### Article 5. Disclosure to Third Parties

We do not share your location with other people or companies. If we add a feature that shares your location, we will get your consent first and tell you the recipient, time, and purpose each time we share it.

### Article 6. User Rights

In `저장된 내 정보` (My Stored Data), you can view your location check records and withdraw consent. If you withdraw consent, we immediately delete your distance data and records. Turning off location permission for this site on your phone stops location checks. If a record is incorrect, use the contact details in Article 1 to request a correction.

### Article 7. Children Under 14 and Persons with a Duty of Protection

Children under 14 participate without consenting to location checks. Before collecting location information from a child under 14, we obtain consent from their legal representative. The legal representative may exercise all rights under Article 6. A person with a duty to protect a child aged 8 or younger, an adult under guardianship, or a person with a severe mental disability may consent to the use of location information to protect that person’s life or physical safety. Send proof of the duty of protection and the consent form to the address in Article 1.

### Article 8. Damages and Disputes

If we break the law and cause harm, we will pay compensation. If the parties cannot reach an agreement, they may apply to the Broadcasting, Media and Communications Commission for adjudication or to the Personal Information Dispute Mediation Committee for mediation.

### Article 9. Changes

If we make changes, we will post a notice at [Provider to specify: where to post the notice] [Provider to specify: number of days] days before the changes take effect. These terms apply from [Provider to specify: effective date].

## Questions for Legal Review

In addition to the six [questions to resolve in the canonical spec](PRIVACY-CANON.en.md#what-the-user-needs-to-do), ask the following.

| Question | What changes based on the answer |
| --- | --- |
| Before enabling public access, we store distances based on the locations of photo submissions without asking for location access. Can we do this given that anyone has been able to open the production URL since 2026-12-06? | If this is not allowed, update PRD LQ-03·LQ-09 and the code so that operators review all photos and the service uses no location data before public access is enabled. |
| Does sending an AI app the progress data a participant authorizes on the connection screen count as disclosure to a third party? Can clicking `연결하기` (Connect) on that screen count as consent? | If separate consent is required, list the recipient, data items, purpose, and retention period on the connection screen and obtain consent separately. |
| Can we keep the row for a disconnected AI app (app name, permissions, and timestamps)? | If this is not allowed, ask the server team to change the database so it deletes the row when the user disconnects the app or deletes their account. |
| Should operator access logs be covered in the privacy policy for participants or in an internal operator policy? | If they are covered separately, remove the `운영자` (Operator) row from the privacy policy. |
| We store AI chat questions and answers and AI app tool calls with the associated account for 90 days. Is it enough to disclose this in the privacy policy and let users delete their own records, or must we get separate consent before they use chat? | If consent is required, ask for it at the first chat question and on the AI app connection screen. Keep no records for people who decline. |
| When the answer engine is enabled, questions go to Anthropic in the United States. Is it enough to disclose this as outsourced processing, or must we obtain consent for cross-border transfers? | If consent is required, ask for it on the chat screen before enabling the engine. |
| Who is the processor for Neon managed by Vercel? | Update the second row of the service provider table. |

## Official Sources Consulted

- Personal Information Protection Commission, [Guidelines for Drafting Privacy Policies (2026.4. revision)](https://www.pipc.go.kr/np/cop/bbs/selectBoardArticle.do?bbsId=BS217&mCode=D010030000&nttId=12018). Posted on 2026-04-23. We rechecked the post title and attachment filename on 2026-12-06. The items to include are listed in the attached PDF.
- Personal Information Protection Commission, [Comprehensive Guide to Personal Information Processing](https://www.pipc.go.kr/np/cop/bbs/selectBoardArticle.do?bbsId=BS217&mCode=D010030000&nttId=11352). Click-to-consent and where to display notices.
- National Law Information Center, Personal Information Protection Act [Article 15](https://www.law.go.kr/법령/개인정보보호법/제15조)·[Article 22](https://www.law.go.kr/법령/개인정보보호법/제22조)·[Article 28-8](https://www.law.go.kr/법령/개인정보보호법/제28조의8)·[Article 30](https://www.law.go.kr/법령/개인정보보호법/제30조)·[Article 38](https://www.law.go.kr/법령/개인정보보호법/제38조), [Standards for Measures to Ensure the Security of Personal Information](https://www.law.go.kr/행정규칙/개인정보의안전성확보조치기준).
- National Law Information Center, Act on the Protection and Use of Location Information [Article 9-2](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제9조의2)·[Article 12](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제12조)·[Article 15](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제15조)·[Article 16](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제16조)·[Article 19](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제19조)·[Article 23](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제23조)·[Article 24](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제24조)·[Article 25](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률/제25조), [Enforcement Decree Article 26-2](https://www.law.go.kr/법령/위치정보의보호및이용등에관한법률시행령/제26조의2), [Standards for Administrative and Technical Safeguards for Location Information](https://www.law.go.kr/행정규칙/위치정보의관리적·기술적보호조치기준).
- Broadcasting, Media and Communications Commission, [Guide to the Location Information Act](https://www.kmcc.go.kr/download.do?fileSeq=53868). Who must file (pages 30·59).
- [Location Information Support Center](https://www.lbsc.kr/), [Online Civil Service Center filing for location-based service businesses](https://www.emsit.go.kr/cp/cv/Cp1440000_0182_03Reg.do).
- [Cloudflare log retention](https://developers.cloudflare.com/workers/observability/logs/workers-logs/), [R2 data location](https://developers.cloudflare.com/r2/reference/data-location/), [Cloudflare privacy policy](https://www.cloudflare.com/privacypolicy/), [Neon restore window](https://neon.com/docs/introduction/restore-window).
- [Anthropic API retention period](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data), [Anthropic Privacy Policy](https://www.anthropic.com/legal/privacy). We read these on 2026-12-07.

We read the statutory provisions and the guide while writing the [canonical spec](PRIVACY-CANON.en.md) on 2026-12-05. On 2026-12-06, we could not read the National Law Information Center’s statute pages automatically (the pages render with scripts), so we did not recheck the text of the cited articles.
