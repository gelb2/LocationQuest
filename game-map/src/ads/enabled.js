// 정본: [하늘 광고 매체](../../../SKY-ADS-CANON.md#하늘-광고-매체)
// 서울 자리 자료를 쓰는 광고(광고판, 시내버스)를 여는 조건. 다른 것에 기대지 않아 지도가 그대로 읽는다.

/** 서울이면 주소와 도시 설정에 상관없이 늘 켠다. 광주는 하늘 광고와 트럭만 열고(world-real/map/billboards.js) 서울의 자리와 버스는 쓰지 않는다. */
export function skyAdsEnabled(city) {
  return city?.id === 'seoul';
}
