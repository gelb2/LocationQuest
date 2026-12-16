# Canonical Spec for Place Data and Registration

[안내](../CANONICAL.md#문서-등급) · [PRD](../PRD.md) · English translation · [한국어 원문](../PLACE-DATA-CANON.md)

[Canonical spec](CANONICAL.en.md#document-tiers) · [PRD LQ-01](PRD.en.md#first-trial-scope)

**Both administrators and signed-in users can register places.** Administrators can register and publish places directly. Regular users can submit new places or propose corrections or closures for existing places. Maps and quests use the place versions published on the server.

The server manages participant identities, roles, duplicate checks, published versions, change history, and quest references. The web app handles input and display. Even with static web hosting, the app needs managed authentication, a managed database, managed file storage, and server-side permission checks. The first production release can run on a single small backend. For hosting and the runtime environment, follow the [Infrastructure Canonical Spec](INFRASTRUCTURE-MIGRATION-CANON.en.md). For the framework, follow the [Web Architecture Canonical Spec](WEB-ARCHITECTURE-CANON.en.md). Choose a spatial index when implementing geographic queries.

## Place Schema

The table and field names describe the logical schema. The PRD and the actual migrations follow these definitions. The first migration separates published versions from permanent place, entrance, and item IDs. Composite foreign keys ensure that price observations and photo entrances belong to the selected published version. [Database migration](../db/migrations/001_places_and_quests.sql)

| Table | Key fields and relationships | Purpose |
| --- | --- | --- |
| `places` | `place_id`, `status`, `current_public_version_id`, `merged_into_place_id` | Permanent place ID issued by the service and shared by maps and quests. Place statuses are active, paused, archived, and merged. |
| `place_versions` | `place_version_id`, `place_id`, `version_no`, name, place type, administrative division code, address, floor and unit, representative coordinates, access and operating conditions, `verified_at`, `published_at`, `submission_id` | Published place information as of the review. Preserve each version after publication and publish corrections as new versions. Version numbers are unique within each place. |
| `place_entrances` | `entrance_id`, `place_id`. Store the role, WGS84 coordinates, directions, and verification timestamp in `place_entrance_versions` for each published version | Actual arrival points, such as entrances and photo spots. These are distinct from the representative coordinates for a market or park. |
| `place_items` | `item_id`, `place_id`, name, options and specifications, active status | Identifies products or menu items at the place. An item keeps its ID when its price changes. |
| `place_observations` | `observation_id`, `place_version_id`, `item_id` (if applicable), observation type and value, `observed_at`, `valid_until` (if applicable), `source_id`, review status | Evidence for prices, opening hours, stock, and access conditions. Store prices as whole Korean won with the unit of sale. Add a new observation to preserve the previous value. |
| `place_sources` | `source_id`, source type, provider, permitted external IDs and references, acquisition and verification timestamps, permitted scope of reuse | Tracks on-site observations, operator registrations, user submissions, and permitted public data. Places and their items or prices can link to different sources. |
| `place_version_sources` | `place_version_id`, `source_id`, field supported by the source | Links values in a published version, such as the name, coordinates, and entrances, to their sources. |
| `place_submissions` | `submission_id`, `submitted_by`, type, target `place_id` and base version (for corrections), proposed values, evidence references, status, `reviewed_by`, decision reason and timestamp, `published_version_id` (if applicable) | New place submissions, corrections, closure reports, and review history. New place submissions arrive without a target place ID. On approval, link the submission to an existing place or create a new ID. |
| `place_media` | `media_id`, `submission_id`, storage key, publication status, retention period | Manages original photos from place submissions and their approved public copies. Quest verification photos link to a separate attempt record. |

Map display coordinates use WGS84. Geographic coordinates, place entry points, and pin positions in 2D and 3D views serve different purposes. The server checks that the current published version belongs to the same place. When adding entrances and item observations to a quest, it also checks that they link to a published version of the same place. A matching business name or nearby coordinates alone do not trigger an automatic merge. The operator compares the branch, address, floor, entrance, and permitted source IDs. Preserve merged IDs and resolve new lookups to the primary place. Keep the versions referenced by existing quests.

### Sources for Places Created from Public Data

Each place registered through a course file comes from a single source data record. Put the original record number for each place in `record` or `osm`. Use `bus/<표지 번호>` for bus stops, `park/<지번>` for Gwangju parks, `bridge/<시설 번호>` for Gwangju bridges, `building/<지번>` for buildings, `way|node|relation/<번호>` for OpenStreetMap, and `heritage/<번호>` for national heritage sites. Keep the original record number once registered. If the number changes, the registration command creates a new place.

The place’s source URL points to the resource that contains the original record. For bus stops, use the nationwide bus stop location dataset (15067528). For Gwangju parks, use 15120882. For Gwangju bridges, use 15120675. For buildings, use V-World’s integrated GIS building dataset. For the small gym in Songjeong-dong, which was added as a point from Gwangju’s sports facility data, use 15120877. For national heritage sites, use the detail page URL on the National Heritage Portal. For OpenStreetMap, use the URL of the feature. In the course file, put the URL in the place’s `source.url` and keep the provider name from the course. The registration command uses the provider and original record number to find the same place. If a bus stop list URL is attached to a place other than a bus stop, the registration command stops without saving anything. [Migration 033](../db/migrations/033_place_source_urls.sql) corrects URLs for sources that are already registered.

- Store source files in `game-map/.terrain-cache/public-data/world2/` under the base directory. Do not use files from temporary directories that will be deleted to create places, courses, or map images.
- For each file, record the provider, download location (URL or public data ID), download method, terms of use, version, size, and SHA-256 in the [source data inventory](../db/places/sources.csv). Add a row whenever you use a new data source.
- If you cannot verify a web document’s terms of use, write a single line stating a verified fact in your own words and include the source URL. Do not copy sentences verbatim.
- A place story’s source points to the material where the fact was found. `check_places.py` fails if it cannot find the story’s numbers or waterway names, or the words in the evidence column, in the saved copy. Remove any fact you cannot find from the story. [Evidence tracing results](db/places/README.en.md#source-verification-results)
- Before registering places in production, `python3 db/places/check_places.py` must exit with 0. If the hash status is `다름` (different), the agency has uploaded a new version. Recheck the places that changed.

See [Place and course data and how they were created](db/places/README.en.md) for each source’s version and hash, the commands used to create the data, and the results.

Search provider responses can supply candidates for registration. In the service database, record values that you verified directly or are permitted to store and reuse, along with their sources. Using an external ID as the service’s place ID makes it harder to switch providers or link records from two sources to the same place. [Local data sources and scope of use](research/PLACE-DATA-REVIEW.en.md)

## Registration and Correction Policy

| Role | Allowed actions | Publication rules |
| --- | --- | --- |
| Visitor | View published places and public data | Can query only published versions. |
| Signed-in user | Submit new places, suggest corrections to addresses, entrances, prices, and business information for existing places, report closures, and view their own submissions and the reasons for decisions | Submissions go into a queue. The system applies them to place or observation data when an administrator approves them. |
| Place administrator | Register and edit places directly, review and reject submissions or request revisions, merge duplicates, publish and pause places | Direct registrations also go through required field, coordinate, and source checks before publication. Record who took the action and why. |
| Server-side quest issuance | Reads published places, verified entrances, and valid observations to generate mission candidates. | Exclude places from quest issuance if required information or on-site access is uncertain. |

Administrator registrations and user submissions use the same validation and publishing functions and the same submission records. An administrator can register, review, and publish a place in one operation. The server determines the author and role from the signed-in account. It does not accept the role or publication status supplied in the request as authoritative. Regular users cannot access other users’ submissions or photos and have no permission to change published places. Grant place administrator permissions separately from permissions to review quests or issue rewards.

The submission workflow is **Draft → Submit → Review → Publish, reject, or request revisions**. Resubmit after making revisions. If two different submissions attempt to edit the same place version, the server checks immediately before approval that the base version is still current. If another edit has already been published, the administrator compares the changes and approves the submission again. Save the place version, approve the submission, and update the published version pointer in a single transaction. Retrying the same request must not create duplicate submissions or published versions.

## Quest issuance and operations

The [canonical spec for quest issuance and photo verification](QUEST-SYSTEM-CANON.en.md) defines how to use public data to identify candidates for quest issuance, how to pin place and product versions to an attempt, and how to import public data.

- When issuing a quest, pin the public place version, the entrance to use, the required product and price observations, and the completion criteria. This lets you reconstruct the basis for an earlier decision even if prices change later.
- Stop issuing new quests when you confirm that a place has closed or is unsafe to enter. For attempts already issued, an operator stops the attempt or directs the participant to a replacement mission, then records the reason.
- Send only public place photos to the client. The person who submitted the report and staff with review permissions can view the original evidence. The operations policy defines what is made public and how long records are kept.
- The initial implementation covers **direct registration by admins, user reports for new places and edits, admin review, public lookup, and integration with quest issuance**. Consider automated imports, automatic approval, and an advanced merge UI after measuring actual operating volume.

## Initial test API and verification

| Route | Contract |
| --- | --- |
| `GET /api/places/[placeId]` | Returns the currently active public version, entrances, product observations, and sources. Returns 404 before publication and after the place closes. |
| `POST /api/place-submissions` | Signed-in users report new places, edits, or closures. Admins can also send `publishReason` to publish directly in the same operation. |
| `GET /api/place-submissions/[submissionId]` | Only the submitter or a place admin can view the proposal and its review decision. |
| `GET /api/admin/place-submissions` | A place admin can list up to 50 recent pending submissions. Use the same submission lookup route to view details. |
| `POST /api/admin/place-submissions/[submissionId]/review` | A place admin saves one of `published`, `rejected`, or `revision_requested` along with a reason. |
| `PATCH /api/admin/places/[placeId]/availability` | A place admin pauses or resumes new quest issuance. The API records the reason, the admin, and the time. Paused places are excluded from public lookups and new proposals. Edits made during a pause preserve the paused state. Missions already issued stay active. If the request also includes `stopActive`, the API stops missions with no photo submitted and shows participants the reason. The place pause and mission stops run in one transaction, so a place cannot be paused with those missions left active. |
| `POST /api/admin/places/availability-batch` | A place admin uses a single reason to pause new quest issuance for the places selected on the source version screen. [Impact of a new version and bulk pause of new quest issuance](SOURCE-PIPELINE-CANON.en.md#impact-of-a-new-version-and-bulk-pause-of-new-issuance) defines the selection limit, version checks, and when to reject the entire batch. |

Place admins handle registration, edits, reviews, pauses, and closures at `/admin/places`. The submission review detail shows the Gwangju administrative neighborhood containing the first entrance coordinates (`광주시 <동>` (Gwangju <neighborhood>), or `광주시 밖` (Outside Gwangju) if the coordinates are outside the city) in place of the region code. The [neighborhood boundaries](../src/features/manage-places/dong-outlines.ts) are simplified outlines of Gwangju's 16 neighborhoods that [Build boundaries](../src/features/manage-places/build_dong_outlines.py) generates from Statistics Korea's SGIS administrative neighborhood boundaries (vuski/admdongkor ver20261001, CC BY 4.0). At `/places/report`, participants report new places, edits, and closures, and view the reasons for review decisions. If a reviewer requests revisions, participants edit the prefilled form and resubmit. The form accepts entrance coordinates in `위도, 경도` (latitude, longitude) order and interprets price observation times as Korea local time. Participants can use their current location or drag the Gwangju street map to select the entrance without typing coordinates. The participant screen asks whether they verified the information on site or consulted public material, and omits the region code and data usage scope fields. If they select public material, the form asks for its address.

Write requests require `Idempotency-Key`. New-place and edit submissions accept the name, type, administrative area, address, sources, a list of verified entrances, and a list of price observations. To reuse an existing entrance or product, include its ID. Edit submissions include the complete version to publish. Edit and closure submissions include `placeId` and `baseVersionId`. When resubmitting after a revision request, use a new request key and preserve the previous review decision. If one edit based on the same version has already been published, a later approval attempt returns `STALE_PLACE_VERSION`. Compare the edit with the new base version, then file a new submission. Approving a closure preserves the last public snapshot and quest issuance history and archives the place.

Checks cover preventing users from publishing directly or accessing other users' submissions, registration and retries, approval after revision, concurrent edits, stopping quest issuance after closure, and preserving the versions pinned to earlier quest issuances. [Place API checks](../verification/check-web.py) · [Publication transaction](../db/migrations/005_place_publication.sql)
