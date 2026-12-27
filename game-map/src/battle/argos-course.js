// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지) · [웨이브](../../../design/BATTLE-CANON.md#웨이브)
import { courseFrom, openCourses, withoutCourses } from '../../../src/shared/argos-course/own.mjs';
import { publishedContent } from '../../../src/shared/published.mjs';
import { knowPlaces } from './own-places.js';

/** 지금 쓰는 출발지, 길, 웨이브. 운영 화면에서 저장한 값을 받기 전에는 기본값이다. */
export const course = courseFrom();
let ready;

/** 로딩에서 한 번 받는다. 받지 못하면 기본값으로 돈다. 전투가 열린 뒤에는 바뀌지 않는다. */
export const courseReady = options => ready ??= publishedContent('/api/map/argos-course', options)
  .then(content => {
    if (!content) return;
    Object.assign(course, courseFrom(content));
    knowPlaces(course);
  });

/** 작전 지도와 전투가 고르는 코스인지. 운영 화면에서 지우거나 숨긴 코스는 아니다. */
export const isCourse = id => openCourses(course).some(row => row.id === id);

/** 도로망이 바뀌어 길이 끊긴 코스를 뺀다. 작전 지도를 준비하는 로딩에서만 부른다. */
export function dropCourses(ids) { Object.assign(course, withoutCourses(course, ids)); }
