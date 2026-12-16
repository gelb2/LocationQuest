# Geojimap's Web Map and Place Data Sources

[안내](../../CANONICAL.md#문서-등급) · [PRD](../../PRD.md) · English translation · [한국어 원문](../../research/GEOJIMAP-BROWSER-REVIEW.md)

[Record](../CANONICAL.en.md#document-tiers) · [LocationQuest PRD](../PRD.en.md)

2026-12-02. The earlier investigation covered the official overview and Zenith materials. This time, we used REA to open the live web app in a fresh Chrome/Chromium 158.0.8127.89 profile without signing in. We observed browser requests and responses equivalent to those shown in the developer tools Network tab. We searched for “Bulbaekdang” in the public search box and checked “Search results · 1 place” and the displayed menu against the API response. In a separate run, we waited for the map to finish initializing without running a search. [Live Geojimap web app](https://xn--v69ak0xskm.com/) · [Observation record](../../evidence/geojimap-browser-20261202.json)

## Verified Structure

| Role in the UI | Data observed in the browser |
| --- | --- |
| **Naver Maps SDK and base map** | Requests for `oapi.map.naver.com/openapi/v3/maps.js` and `maps-gl.js` succeeded, as did map authentication. The browser received map styles, sprites, and fonts from `mape.pstatic.net` and vector tiles from `map.pstatic.net`. We also verified the Naver logo in the map DOM. |
| **General POIs on the base map** | Naver tile requests included the `standard_schema_poi_local` layer. We observed it as a POI layer included in the map. We did not analyze the full set of points in the layer or their sources. |
| **Geojimap restaurant search and restaurant records** | The `/v1/restaurants/search` endpoint on `api.hobos.studio` returned 30 rows. The records we observed included Geojimap IDs, business names, addresses, latitude and longitude, and recent menu item names and prices. The browser included bounds, a price range, categories, and other parameters in the request. |
| **Restaurant markers on the Geojimap map** | In a separate initialization run, `/v2/map/viewport/search` on the same server returned HTTP 200. The request included map bounds, zoom, layers, and filters. The response contained restaurant, place, and discount groups, along with marker and cluster structures. We verified 22 individual restaurant markers in the response. The place and discount marker arrays were empty in this capture. |
| **Geojimap search results and photos** | The browser sent `불백당` (Bulbaekdang) from the search box to `/v1/restaurants/text-search`. The response contained 1 row with “gochujang bulbaek” (grilled pork in chili paste) priced at 6,000 won, plus the address and coordinates. The UI showed the same menu item and price. `/v1/restaurants/images/search` returned restaurant ID and image URL fields. |

In the deployed JavaScript file `index-CvWTV9YD.js`, we also verified the endpoint paths and input mappings for the viewport and restaurant list requests. We saved the file hash and byte offsets in the observation record. The web app we observed used Naver to render the map. We observed no Kakao Maps SDK or tile requests in that run.

In the [follow-up investigation into restaurant and place data sources](HOBOS-DATA-ORIGIN-REVIEW.en.md), we compared a developer interview about how restaurants were initially added, the current user submission history, and Naver business name search results.

## The User's Recollection and What We Verified

The findings match the structure the user described. **The Naver SDK renders the base map and its general place layer. Geojimap fetches and displays its own restaurant markers, menu items, prices, and photos from a separate API.** They appear on the same screen, but the browser receives them through different endpoints and in different data structures.

The initial observation identified **the servers that deliver data to the browser**. We have yet to verify where the Geojimap server gets its initial list of businesses and their coordinates, whether it uses map search or public data internally, or how it reviews user submissions. The official overview confirms features that use prices, photos, and recent reports submitted by users. The absence of a source field in one restaurant search response does not establish where the full set of records came from. The 6,000 won price is what the UI displayed in this run. [Official Geojimap overview](https://xn--v69ak0xskm.com/about)

During the first search run, one initial viewport request was interrupted. In a separate run, we captured a successful viewport response. A follow-up attempt to open the details view by clicking a restaurant pin timed out, so the details view and the inner workings of the submission flow were outside the scope of our findings. The native app was also outside the scope of the investigation.

## What to Apply to LocationQuest

Keep the map provider separate from the place database that quests use. Initially, the map SDK or external map links will handle directions. Our server will manage place IDs, entrances, products, prices, verification timestamps, and completion criteria for places we have verified directly or confirmed we have permission to use. If we need an embedded map, use the viewport bounds and zoom level to load places. If we later need a separate 3D or isometric view, associate its display coordinates with the same place IDs. [Regional data collection design](PLACE-DATA-REVIEW.en.md) · [Pre-PRD technical review](../records/PRE-PRD-TECHNICAL-REVIEW-20261202.en.md)
