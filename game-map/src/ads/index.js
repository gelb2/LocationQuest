// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// 지도의 하늘 광고. 서울 지도에서 주소에 `ads=1`이 있거나 도시 설정의 `ads`가 true일 때만 불러온다(map.js가 동적으로 읽는다).
// 광주와 광고를 끈 서울은 켜는 조건(enabled.js)만 읽고 광고 모듈(sky.js와 모형·그림)은 받지 않는다.
export { prepareSkyAds } from './sky.js';
export { skyAdsEnabled } from './enabled.js';
