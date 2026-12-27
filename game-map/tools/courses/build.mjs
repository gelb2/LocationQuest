// 정본: [서울 관광코스](../../../QUEST-COURSE-CANON.md#서울-관광코스)
// 코스 목록(geodata/cities/seoul/courses.json)의 장소를 지도 조각 위에 놓고 걷는 길을 이어 src/explore/courses/courses.json 에 적는다.
//   node game-map/tools/courses/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { index, sceneOf } from './scenes.mjs';
import { centerOf } from '../../src/mapped/mode-address.js';
import { tileFrame } from '../../src/mapped/tile-index.js';
import { cost, paintGrid } from '../../src/mapped/course-grid.js';
import { cheapest, mainStreets, nearestWalk, smooth } from '../../src/mapped/course-walk.js';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const list = new URL('../../src/explore/courses/courses.json', import.meta.url), region = 'jongno', margin = 300;
export const frame = tileFrame(index, region), origin = read(`../../public/cities/seoul/data/${region}/manifest.json`).originWgs84;
export const sources = read('../../geodata/cities/seoul/courses.json');

/** 점들을 둘러싼 칸 판. */
export function gridAround(points) {
  const xs = points.map(([x]) => x), zs = points.map(([, z]) => z), box = [Math.min(...xs) - margin, Math.min(...zs) - margin, Math.max(...xs) + margin, Math.max(...zs) + margin];
  const x = (box[0] + box[2]) / 2, z = (box[1] + box[3]) / 2;
  const tiles = frame.around(x, z, Math.max(box[2] - box[0], box[3] - box[1]) / 2).map(({ id }) => ({ middle: frame.middle(id), scene: sceneOf(id) }));
  return paintGrid(tiles, box);
}
export const lengthOf = points => points.slice(1).reduce((sum, [x, z], i) => sum + Math.hypot(x - points[i][0], z - points[i][1]), 0);
const degrees = point => centerOf(origin, point).map(value => +value.toFixed(6));

export function makeCourse({ id, title, record, stops }) {
  const spots = stops.map(({ enter, evidence }) => { const [lat, lon] = enter ?? evidence[0].at; return frame.point(lon, lat); });
  const grid = gridAround([...spots, ...stops.flatMap(({ via = [] }) => via.map(([lat, lon]) => frame.point(lon, lat)))]), joined = mainStreets(grid), reached = mainStreets(grid, true), notes = [];
  const stands = spots.map((spot, i) => { const found = nearestWalk(grid, spot, ...stops[i].enter ? [reached, cost.surface] : [joined]); if (!found) throw new Error(`${title} ${stops[i].name} 둘레 200m에 길이 없습니다.`); return found; });
  let before;
  const placed = stops.map(({ name }, i) => {
    const here = stands[i].point, stop = { name, at: degrees(here) };
    if (before) {
      const turns = [before, ...(stops[i].via ?? []).map(([lat, lon]) => nearestWalk(grid, frame.point(lon, lat), joined).point), here];
      const cells = turns.slice(1).flatMap((next, at) => {
        const part = cheapest(grid, turns[at], next);
        if (!part) throw new Error(`${title} ${name} 까지 길이 이어지지 않습니다.`);
        return at ? part.slice(1) : part;
      });
      const line = smooth(grid, cells);
      stop.path = line.slice(1, -1).map(degrees);
      stop.metres = Math.round(lengthOf(line) / 10) * 10;
      const off = cells.filter(point => grid.at(...point) === cost.off).length * 2, road = cells.filter(point => grid.at(...point) === cost.road).length * 2;
      notes.push(`${name} 길까지 ${stands[i].gap.toFixed(0)}m, 걷기 ${stop.metres}m, 점 ${line.length}, 길 밖 ${off}m, 차도 ${road}m`);
    } else notes.push(`${name} 길까지 ${stands[i].gap.toFixed(0)}m`);
    before = here;
    return stop;
  });
  return { course: { id, title, by: record.by.replace('서울특별시 ', ''), date: record.date, stops: placed }, notes, grid };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const made = sources.map(source => { const { course, notes } = makeCourse(source); console.log(`## ${course.title}\n  ` + notes.join('\n  ')); return course; });
  writeFileSync(list, '[\n' + made.map(({ stops, ...course }) => `${JSON.stringify(course).slice(0, -1)},"stops":[\n${stops.map(stop => JSON.stringify(stop)).join(',\n')}]}`).join(',\n') + '\n]\n');
}
