// 정본: [고르기](../../../design/UI-CANON.md#고르기)
import '../pick-list.css';
import { pickList } from '../pick-list.js';
import { placeName, say } from '../shared/copy/index.js';

/** 지도의 구역 목록. `move(구역 id)` 는 구역을 고를 때 부른다. 지도를 끌고 간 뒤에는 지금 구역을 다시 골라 돌아간다. */
export const regionList = (regions, now, move) => pickList({
  className: 'region-list', label: say('지도 구역'), value: now, change: move, again: true, items: regions.map(({ id, title }) => [id, placeName(title)]),
});
