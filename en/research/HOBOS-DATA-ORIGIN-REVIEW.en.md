# Where Hobos Gets Its Restaurant and Place Data

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../research/HOBOS-DATA-ORIGIN-REVIEW.md)

[Record](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md)

2026-12-02 follow-up review of the public web. [Record of browser and deployed file observations](../../evidence/hobos-data-origin-20261202.json)

**Geojimap maintains its own restaurant, menu, and price data. At launch, the developer added about 50 restaurants he found online, then expanded the list through user submissions. The current submission form uses Naver Search to find candidate businesses.** We found no public evidence that a government open data API populates or updates the entire restaurant list. The product uses both external search and its own database.

## Where Each Type of Data Comes From

| Category | Findings | Scope of verification |
| --- | --- | --- |
| Restaurant list at launch | In an interview with Kukmin Ilbo, developer Choi Seong-su said he started with about 50 restaurants he found online. [Kukmin Ilbo interview](https://www.kmib.co.kr/article/20260331500333) | The interview does not say which search service first supplied each restaurant’s coordinates. |
| List expansion and updates | The developer told YTN that users help add, edit, and remove businesses. The current official app description also says the app provides menus and prices shared by users. [YTN interview with the operator](https://radio.ytn.co.kr/program/index.php?f=2&id=108182&page=28&s_hcd=01&s_mcd=0433) · [Official Geojimap app description](https://play.google.com/store/apps/details?hl=ko&id=com.dd1331.beggarmap) | The share of records sourced from submissions and the amount of data the operator imported separately are undisclosed. |
| Candidate businesses to add | The Geojimap restaurant submission form displays “Search by business name (based on Naver results).” A search for “Bulbaekdang Jongno” returned 200 from Hobos’s `POST /v1/places/local-search` and displayed 1 result with an address. The deployed code names the integration for that route `naver-local-search`. | We verified that the form says it uses Naver results and confirmed the corresponding client route. We could not verify which Naver product or contract the server uses, how it transforms the results, or where all the coordinates come from. |
| Geojimap restaurants shown on the map | The same service provides its own restaurant IDs, addresses, coordinates, menus, and prices through restaurant lookups and queries by map bounds. The restaurant detail page also fetched the menu and submission history from the same server. [Earlier map and search observations](GEOJIMAP-BROWSER-REVIEW.en.md) | The base map rendered by the Naver SDK and tiles and the restaurant records maintained by Hobos use separate data paths. |
| Non-restaurant “Places” | The live `/places` page received a record for the Gwanghwamun Blood Donation Center from Hobos’s `/v1/map/places/markers/search` and `/v1/map/places/search`. The bundle also includes the place directory fields `externalSource`, `externalId`, and `sourceCheckedAt`. [Geojimap Places](https://xn--v69ak0xskm.com/places) | The list responses we observed had no source field values. We verified that the client can represent external sources. We could not verify whether actual records use government open data APIs or how batch imports work. |

## Evidence That Geojimap Maintains Its Own Data

All three requests below returned HTTP 200 from the public restaurant detail page. We compared the records and history for the same restaurant. [Public restaurant detail page](https://xn--v69ak0xskm.com/r/%EA%B9%80%EA%B2%BD%EC%9E%90%EC%9B%90%EC%A1%B0-%EC%86%90%EC%B9%BC%EA%B5%AD%EC%88%98-%EB%B3%B4%EC%8C%88-71cb9392-1005-4523-9c65-e68703234107/)

- **Restaurant details.** The record includes an internal restaurant ID, latitude and longitude, creation and update timestamps, and a `naver_place_id` field. This field lets the service link the record to a Naver place.
- **Menu.** The restaurant’s “Kalguksu 5,000 won” is stored and returned as a separate menu record. The response had a `source` value of `legacy_seed`. Its internal meaning and external source remain unverified, so we do not interpret it as referring to the initial 50 restaurants or an open data import.
- **Submission history.** The service returned 4 submissions with different timestamps for one restaurant. Each submission has menu, price, and submission time fields separate from the restaurant record. This web response shows the submission model the operator described.

The deployed JavaScript contains database query mappings with separate names for restaurant details, menus, and submission history. It handles Supabase/PostgREST-style RPC and table requests, and the live web requests went to a Hobos address. This is technical evidence of a data model that Hobos maintains. The hosting setup remains unverified, including whether Hobos hosts the database itself or uses managed Supabase.

## What We Verified About Government Open Data APIs

On the public restaurant detail page, the Places list, and the restaurant submission search, we observed no direct browser requests to the Public Data Portal or VWorld. We also found no occurrences of `data.go.kr`, `data.gg.go.kr`, or `vworld.kr` in 1 deployed JavaScript entry file. The detail-page capture excluded some network events. The response-body capture limit caused the submission search to miss the request we needed, so we ran the search again and recorded only metadata. The second run captured the request and its 200 response. This review could not observe server-to-server calls, scheduled imports, or manual uploads. We therefore **verified that the restaurant service maintains its own data and integrates with Naver Search. Server-side use of government open data APIs remains unverified**.

LocationQuest can start with vetted places, use external search to find candidates to add, and maintain its own place IDs, coordinates, prices, supporting evidence, and change history. We can register open data as a separate source after checking its terms of use and verifying that it matches conditions on the ground. [LocationQuest region data design](PLACE-DATA-REVIEW.en.md)
