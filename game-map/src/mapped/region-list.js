// 정본: [고르기](../../../design/UI-CANON.md#고르기)
import '../pick-list.css';
import { pickList } from '../pick-list.js';

/** 지도의 구역 목록. `move(구역 id)` 는 다른 구역을 고를 때 부른다. */
export const regionList = (regions, now, move) => pickList({
  className: 'region-list', label: '지도 구역', value: now, change: move, items: regions.map(({ id, title }) => [id, title]),
});
