// 정본: [2D 지도와 핀](../../../../design/GRAPHICS-RENDERING-CANON.md#2d-지도와-핀)
import { takeNear, writeNear } from './near-pin.js';
import { arrivalIndex, arrivalQuery } from './across.js';

/** 휴대폰에서 3D를 닫고 2D를 열 때에는 보고 있던 자리와 선택도 주소로 옮긴다. */
export function flatAddress(query, map, city, region, selected, pin) {
  const { renderer, data } = map.view();
  query.delete(arrivalQuery);
  if (renderer?.tiled) {
    const center = map.coords(renderer.looking()), place = data.places.landmarks[selected];
    query.set('city', city);
    query.set('region', region);
    query.set('at', center.map(value => value.toFixed(6)).join(','));
    if (place && !place.live && !place.done) query.set(arrivalQuery, place.id);
  }
  query.set('view', '2d');
  writeNear(query, city, renderer?.tiled ? pin : undefined);
  return '?' + query;
}

/** 핀을 고르면 카메라도 옮겨진다. 핀에서 멀리 끌어 놓은 경우에도 원래 보던 자리를 유지한다. */
export function selectArrival(address, city, explore, renderer, places, next) {
  const near = address.has('nearEvent') || address.has('nearPlace') || address.has('nearDistrict');
  if (near) {
    const pin = takeNear(address, city, next);
    if (pin) explore.resumePin(pin);
  }
  if (!address.has(arrivalQuery)) return near;
  const index = arrivalIndex(address, city, explore.titles.region.id, places, next);
  address.delete(arrivalQuery);
  if (index >= 0) {
    const view = renderer.view();
    explore.select(index, false);
    renderer.restore(view);
  }
  return true;
}
