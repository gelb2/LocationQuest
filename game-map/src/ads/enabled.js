// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// 하늘 광고를 켜는 조건. 다른 것에 기대지 않아 지도(map.js)가 그대로 읽고, 켤 때만 광고 모듈을 불러온다.

/** 서울이고, 주소에 `ads=1`이 있거나 도시 설정(geodata/cities.json)의 `ads`가 true일 때만 켠다. 광주는 늘 끈다. */
export function skyAdsEnabled(city, query) {
  return city?.id === 'seoul' && (query.get('ads') === '1' || city.ads === true);
}
