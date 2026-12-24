// node scripts/seoul-tour-list.mjs — 운영 화면이 쓰는 관광코스 목록(src/shared/seoul-tours/tours.json)을 지도의 코스 목록에서 만든다.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

export const listFile = new URL('../src/shared/seoul-tours/tours.json', import.meta.url);
export async function tourList() {
  const courses = JSON.parse(await readFile(new URL('../game-map/src/explore/courses/courses.json', import.meta.url), 'utf8'));
  return '[\n' + courses.map(({ id, title, by, stops }) => '  ' + JSON.stringify({ id, title, by, stops: stops.map(stop => stop.name) })).join(',\n') + '\n]\n';
}
if (process.argv[1] === fileURLToPath(import.meta.url)) await writeFile(listFile, await tourList());
