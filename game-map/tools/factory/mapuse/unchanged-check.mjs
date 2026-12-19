// 설정이 없는 지도(광주, 종로)가 설정 연결 뒤에도 그대로인지 같은 구도 전후 그림으로 대조한다.
//   node tools/factory/mapuse/unchanged-check.mjs <전 판 저장소 폴더> <이 저장소 폴더> <출력 폴더>
// 두 폴더 모두 npm run -s build:map을 마친 뒤여야 한다. 같은 구도를 각 폴더의 capture.mjs로 찍고 화소 차이를 센다.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const [before, after, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const views = [
  ['광주 경안천', 'view=3d&region=gyeongan&light=day'], ['광주 곤지암', 'view=3d&region=gonjiam&light=day'], ['광주 오포', 'view=3d&region=opo&light=day'],
  ['종로 광화문', 'view=3d&city=seoul&region=jongno&light=day'], ['종로 가까이', 'view=3d&city=seoul&region=jongno&light=day', [160, 60], 2], ['종로 종로타워', 'view=3d&city=seoul&spot=37.5700,126.9830&name=x&still=1&light=day'], ['남산 전체', 'view=3d&city=seoul&region=namsan&light=day'], ['남산 가까이', 'view=3d&city=seoul&region=namsan&light=day', [160, 60], 2],
].map(([name, query, drag, zoom]) => ({ name, query, drag, zoom }));
const run = (root, file) => execFileSync('node', [join(root, 'game-map/tools/capture.mjs'), 'look', file, JSON.stringify(views.map(({ query, drag = [0, 0], zoom = 0 }) => [query, drag, zoom]))], { cwd: root, encoding: 'utf8', maxBuffer: 1e7 });
const log = { before: run(before, join(out, 'before.jpg')), after: run(after, join(out, 'after.jpg')) };
// 시트는 900×700 칸 두 열. 칸마다 화소 차이를 센다(움직이는 물·차·새는 같은 판끼리도 다르다).
const [a, b] = await Promise.all([join(out, 'before.jpg'), join(out, 'after.jpg')].map(file => sharp(file).raw().toBuffer({ resolveWithObject: true })));
const rows = [];
for (const [i, view] of views.entries()) {
  const left = i % 2 * 900, top = Math.floor(i / 2) * 700;
  let sum = 0, over = 0, count = 0;
  for (let y = 0; y < 700; y++) for (let x = 0; x < 900; x++) {
    const at = ((top + y) * a.info.width + left + x) * a.info.channels;
    const d = (Math.abs(a.data[at] - b.data[at]) + Math.abs(a.data[at + 1] - b.data[at + 1]) + Math.abs(a.data[at + 2] - b.data[at + 2])) / 3;
    sum += d; count++; if (d > 12) over++;
  }
  rows.push({ view: view.name, meanDiff: +(sum / count).toFixed(2), overPct: +(over / count * 100).toFixed(2) });
}
const errors = { before: (log.before.match(/^ERR.*$/gm) ?? []).length, after: (log.after.match(/^ERR.*$/gm) ?? []).length };
writeFileSync(join(out, 'result.json'), JSON.stringify({ rows, errors, log }, null, 1));
console.log('페이지 오류 줄', JSON.stringify(errors));
console.log(JSON.stringify(rows));
