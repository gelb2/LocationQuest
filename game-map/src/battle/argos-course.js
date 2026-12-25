// 정본: [목적지와 경유지](../../../design/BATTLE-CANON.md#목적지와-경유지) · [웨이브](../../../design/BATTLE-CANON.md#웨이브)
import { courseFrom } from '../../../src/shared/argos-course/contract.mjs';
import { publishedContent } from '../../../src/shared/published.mjs';

/** 지금 쓰는 출발지, 길, 웨이브. 운영 화면에서 저장한 값을 받기 전에는 기본값이다. */
export const course = courseFrom();
let ready;

/** 로딩에서 한 번 받는다. 받지 못하면 기본값으로 돈다. 전투가 열린 뒤에는 바뀌지 않는다. */
export const courseReady = options => ready ??= publishedContent('/api/map/argos-course', options)
  .then(content => { if (content) Object.assign(course, courseFrom(content)); });
