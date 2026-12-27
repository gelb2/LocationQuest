// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 운영 화면에서 장소의 순서를 바꿀 때 쓰는 길. 코스마다 모든 두 장소 사이의 걷는 길을 미리 찾아 src/shared/seoul-tours/links.json 에 적는다.
//   node game-map/tools/courses/links.mjs   (build.mjs 다음에 돌린다)
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { centerOf } from '../../src/mapped/mode-address.js';
import { frame, lengthOf, makeCourse, origin, sources } from './build.mjs';
import { cheapest, mainStreets, nearestWalk, smooth } from '../../src/mapped/course-walk.js';

export const linksFile = new URL('../../../src/shared/seoul-tours/links.json', import.meta.url);
const degrees = point => centerOf(origin, point).map(value => +value.toFixed(6)), place = ([lat, lon]) => frame.point(lon, lat);

/** 잇달아 있는 장소는 코스의 길을 그대로 쓴다. 그 밖의 쌍도 사이에 있는 `via` 를 지나, 들어갈 수 없는 땅을 같은 자리로 돌아간다. */
export function linksOf(source) {
  const { course, grid } = makeCourse(source), stops = course.stops, stands = stops.map(stop => place(stop.at)), joined = mainStreets(grid), links = {};
  for (let from = 0; from < stops.length; from++) for (let to = from + 1; to < stops.length; to++) {
    if (to === from + 1) { links[`${from}-${to}`] = { path: stops[to].path, metres: stops[to].metres }; continue; }
    const vias = source.stops.slice(from + 1, to + 1).flatMap(({ via = [] }) => via), turns = [stands[from], ...vias.map(at => nearestWalk(grid, place(at), joined).point), stands[to]];
    const cells = turns.slice(1).flatMap((next, at) => {
      const part = cheapest(grid, turns[at], next);
      if (!part) throw new Error(`${course.title} ${stops[from].name}에서 ${stops[to].name}까지 길이 이어지지 않습니다.`);
      return at ? part.slice(1) : part;
    });
    const line = smooth(grid, cells);
    links[`${from}-${to}`] = { path: line.slice(1, -1).map(degrees), metres: Math.round(lengthOf(line) / 10) * 10 };
  }
  return { row: { id: course.id, stops: stops.map(({ name, at }) => ({ name, at })), links }, grid };
}

export const linksText = rows => '[\n' + rows.map(({ links, ...row }) => `${JSON.stringify(row).slice(0, -1)},"links":{\n${Object.entries(links).map(([key, link]) => `"${key}":${JSON.stringify(link)}`).join(',\n')}}}`).join(',\n') + '\n]\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(linksFile, linksText(sources.map(source => linksOf(source).row)));
