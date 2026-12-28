# Fly Pieter Sponsorship and Its Application to LocationQuest

[기록](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../records/BILLBOARD-ADS-FLY-PIETER-20261229.md)

[Record](../CANONICAL.en.md#document-tiers) · 2026-12-29 · [PRD](../PRD.en.md) · [Map ads](../SKY-ADS-CANON.en.md)

Fly Pieter places sponsor ads in a free flight game and gives advertisers their own Stripe link on the entry screen. LocationQuest has a local preview for assigning mock fixed-term sponsorships to plane banners, digital screens, and printed billboards. Seoul covers all three formats. Gyeonggi Gwangju covers the towed banner.

## Sources and Revenue

Sources were read on 2026-12-29. The public Instagram description and X's official embed responses provided the original posts.

| Source | Finding |
| --- | --- |
| [@alwayslevelup02 reel, 2026-12-27](https://www.instagram.com/reel/DhewGwfNqWN/) | Describes Pieter Levels's free flight game, aerial billboards, a roughly $30 fighter, and monthly revenue at day 17. The [developer's build log](https://levels.io/fly-pieter-com-vibecoded-flight-simulator/) identifies Fly Pieter. |
| [First build post, 2025-02-22](https://x.com/levelsio/status/1893350391158292550) · [Ad plane, 2025-02-26](https://x.com/levelsio/status/1894757866646434268) | Levels released a browser flight game and added a small plane displaying his own Photo AI brand. In a [2025-03-03 post](https://x.com/levelsio/status/1896573348827820470), he said he was setting up the buyers' blimps and ads. |
| [Day 10 founder post, 2025-03-03](https://x.com/levelsio/status/1896690611257844116) | The post listed 19 blimps sold at various prices for $38,000 per month and 12 sales of the F-16 for about $360. The post added them into a $38,360 figure. The F-16 sales belong outside recurring ad contracts in this analysis. |
| [Day 13 founder post, 2025-03-06](https://x.com/levelsio/status/1897784027186446820) | Levels reported $67,000 in monthly recurring revenue and named Bolt's sponsorship of the clouds. This shows a sponsorship attached to a game-world object. |
| [Day 17 founder post, 2025-03-11](https://x.com/levelsio/status/1899596115210891751) | Levels reported $87,000 in monthly recurring revenue (MRR) and about $1 million annualized. Twelve months at that rate would be $1,044,000. He also reported three remaining ad slots and 320,000 people who had flown. The public post did not establish contract-level receipts, renewals, cash collected in 17 days, or net profit. |
| [The developer's project list](https://levels.io/projects) | Levels classifies the game as a project that took off and made money without proving sustainable. The day-17 snapshot shows early demand. Renewal performance needs its own evidence. |

## Public User Flows

| Role | Fly Pieter | LocationQuest trial |
| --- | --- | --- |
| Player | Enter a name and join [v1](https://fly.pieter.com/1) or [2.0](https://fly.pieter.com/). The v1 vehicle list shows a free Cessna and a $29.99 F-16. | Choose a city, then Explore or ARGOS deployment. The 3D map shows media available for its city and camera. |
| Advertiser | Both versions link to Stripe for sponsors and to [Simple Analytics](https://dashboard.simpleanalytics.com/fly.pieter.com). Current prices, availability, and the post-order artwork flow remain unverified. | Propose a city and mode, placement, dates, and artwork in the required format. The local trial reads these inputs from a mock campaign file. |
| Operator | The developer said he was setting up buyers' blimps and ads. The public screens provide no operator workflow, reporting, or review evidence. | Change approvals and dates to see the proposed inventory and creative. Withdrawal, expiry, overlapping approvals, and an invalid format fall back to demo artwork. |

## Map Integration Points

[#895](https://github.com/gelb2/LocationQuest/pull/895) connected Seoul's screens, rooftop billboards, and banner planes. [#910](https://github.com/gelb2/LocationQuest/pull/910) added crop-duster, truck, and cloth placements. Both PRs used `ads=1`. At baseline `8a19b9c3e`, the [shared map](../../game-map/src/world-real/map/billboards.js) prepares ads for Seoul and Gyeonggi Gwangju by default. The [catalog](../../game-map/src/ads/catalog.js) assigns four demo advertisers locally. The [impression log](../../game-map/src/ads/exposure.js) retains the latest 200 entries in the tab.

| Media | Placement checked by the preview | Scene constraints |
| --- | --- | --- |
| Towed plane banner | Seoul and Gyeonggi Gwangju, the C-130J and PA-25, 39.6×13.2 m. Creative `banner`, 2048×683 px. | The [aerial code](../../game-map/src/ads/sky.js) alternates these aircraft with the airship. The battle camera has limited sky visibility. Existing occlusion, reduced-motion, pause, and home-screen rules apply. Demo creatives rotate with passes. |
| Digital screen | Seoul wall `-19_0/wall-screen/0`, source `screen/58`. Creative `screen`, 1920×1080 px. | Check day and night readability. A screen that wraps a corner needs a shared contract placement before it enters the inventory. |
| Printed billboard | Seoul roof `-10_6/roof-board/1`, source `permit/15124236/15`. Creative `board`, 2048×1024 px. | Check location and print material. The contract must define what happens if a battle destroys the sponsored board before enabling any relocation. |
| Gwangju ground media | Wall screens and printed rooftop billboards are unsupported. Both modes skip the Seoul ground-placements file for Gwangju. | Gwangju's aerial and truck placements follow their own existing visibility rules. |

The preview calculates the format and demo assignment from the current placement file. Reordering faces of the same kind in a tile can give the next face the previous face’s ID. At approval, the operator records the source, position, direction, slope, building key, and face dimensions from `--fingerprint`. If the current fields differ, the preview shows the current face’s demo artwork even when its ID matches.

### Full Seoul Ground Inventory

The [Seoul placement file](../../game-map/public/ads/seoul-ground-sites.json) at `8a19b9c3e` contains 28,635 ad faces and 28,599 placements. The 46 split faces that share a source on wrapped screens count as 10 placements. The front and back of a structure count separately when the catalog assigns separate creative. The table counts faces. Use `--inventory` for the placement totals and example IDs.

| Media | Faces by creative format |
| --- | --- |
| Wall screen | screen 2,825 · shelter 59 · side 22 · banner 19 · board 13 · column 9 · pole 7 |
| Projecting screen | pole 1,649 front · 1,649 rear |
| Media pole | pole 18 front · 18 rear |
| Pole screen | screen 7 front · 7 rear · board 6 front · 6 rear |
| Rooftop screen | screen 121 |
| Printed rooftop billboard | screen 157 · board 122 · shelter 36 · side 34 · banner 31 · column 5 · pole 1 |
| Pole billboard | board 30 front · 30 rear |
| Shelter and column | shelter 18,676 at stops · column 2 and shelter 2 on ad columns |
| Wall cloth, plaza cloth, roof floor, and balloon | wall cloth column 1,428 · plaza cloth board 141 · roof floor board 1,365 · balloon column 140 |

The two default ground samples demonstrate scheduling. The baseline file contains 6,301 eligible digital screens (screen and pole) and 182 eligible printed billboards (board), excluding wrapped faces. `--site` accepts other Seoul IDs in that set. The inventory counts map data, independent of sponsorship availability or visibility.

## Contracts and Updates

Direct sponsorship is modeled as one placement for an approved date range. Potential reporting includes contracted placement-days and verified visibility. The [IAB and MRC in-game measurement guidelines](https://www.iab.com/wp-content/uploads/2022/08/In-Game-Advertising-Measurment-Guidelines_08.31.2022.pdf) cover visible area, occlusion, angle, duration, and invalid traffic. Report visibility independently of contract days. For the [earlier network proof of concept](BILLBOARD-ADS-INTEGRATION-20261212.en.md), use the network's figures for eligible impressions and payouts. The trial has no revenue estimate or payout model.

Updates without reinstalling require one approved revision for placements, dates, and creative files. A new revision needs date, city, mode, and format checks. Verify expiry and withdrawals on map entry. For an open scene, test cache lifetime and a safe next refresh point. If the revision or creative is unavailable, fall back to demo art before displaying expired content. Check mixed revisions and rollback, long-lived scenes, offline reentry, and the memory and frame cost of updating the texture array before connecting to the product. The local command rereads JSON on each invocation.

[Preview and verification commands](../research/billboard-ad-poc/README.en.md#local-fixed-term-sponsorship-preview)
