// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 광주 탐색의 걷기 코스. 등록 파일(db/places)의 장소와 걷는 길을 화면이 읽는 모양으로 옮겨 src/explore/courses/courses-gwangju.json 에 적는다.
//   node game-map/tools/courses/gwangju.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ids = ['gyeongan', 'walk-paldang', 'walk-docheok', 'walk-dojagi', 'walk-toechon', 'walk-gonjiamcheon', 'walk-tanbeol', 'walk-sangnim'];
export const listFile = new URL('../../src/explore/courses/courses-gwangju.json', import.meta.url);
const read = id => JSON.parse(readFileSync(new URL(`../../../db/places/${id}.json`, import.meta.url), 'utf8'));
// 좌표 두 점의 거리(m). 코스 목록의 시험과 같은 식이다.
const between = (a, b) => Math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 111000 * Math.cos(a[0] * Math.PI / 180));

export function gwangjuCourses() {
  return ids.map(id => {
    const { program, places } = read(id);
    const stops = places.map(({ name, latitude, longitude, path }, index) => {
      const at = [latitude, longitude];
      if (!index) return { name, at };
      // 저장한 길은 두 장소의 자리까지 담는다. 목록에는 사이의 점만 적는다.
      const middle = path.slice(1, -1), line = [[places[index - 1].latitude, places[index - 1].longitude], ...middle, at];
      const metres = Math.round(line.slice(1).reduce((sum, point, i) => sum + between(line[i], point), 0) / 10) * 10;
      return { name, at, path: middle, metres };
    });
    return { id, title: program.name, by: '광주시', stops };
  });
}
export const textOf = list => '[\n' + list.map(({ stops, ...course }) => `${JSON.stringify(course).slice(0, -1)},"stops":[\n${stops.map(stop => JSON.stringify(stop)).join(',\n')}]}`).join(',\n') + '\n]\n';

if (process.argv[1] === fileURLToPath(import.meta.url)) writeFileSync(listFile, textOf(gwangjuCourses()));
