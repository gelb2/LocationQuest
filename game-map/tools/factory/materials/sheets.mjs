// 구역 시트 판정(실행기의 sheets 단계)에서 materials가 내는 값: T6(노멀 방향)과 T7(민무늬 벽) 숫자, 같은 구도 그림 목록.
//   node game-map/tools/factory/materials/sheets.mjs --zone <구역> --run <번호> --out <폴더>   (heavy.sh browser로 부른다)
// T6: 구역에서 쓴 외벽마다 빛을 좌우로 바꿔 찍어 줄눈 양옆 밝기차의 부호가 반대면 통과(street-render.mjs T6).
// T7: 6 m에서 창 없는 벽 밝기 표준편차가 광주 기준(같은 재료의 지금 팔레트로 같은 장면을 찍은 값)의 0.7배 이상이면 통과(street-render.mjs T7).
// T8과 W1은 통과를 정하지 않는다(ok = null): 사진·광주·우리 화면을 같은 구도로 놓은 그림(images)과 T6·T7 숫자까지만 낸다.
// 종료 코드 0 = 끝남(실패 항목이 있어도), 1 = 프로그램이 깨짐.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const { values: { zone, run = 'manual', out } } = parseArgs({ options: { zone: { type: 'string' }, run: { type: 'string' }, out: { type: 'string' } } });
if (!zone || !out) { console.error('--zone과 --out이 필요하다'); process.exit(1); }
const CACHE = process.env.FACTORY_CACHE ?? join(here, '../../../.terrain-cache'), F = join(CACHE, 'seoul/factory');
mkdirSync(out, { recursive: true });

// 구역의 조각과 그 조각의 설정이 쓴 외벽 이름.
const manifest = JSON.parse(readFileSync(join(CACHE, 'seoul/places', `${zone}-manifest.json`), 'utf8')).zone;
const east = manifest.tiles_east, south = manifest.tiles_south, tiles = [];
for (let x = east[0]; x <= east[1]; x++) for (let z = south[0]; z <= south[1]; z++) tiles.push(`${x}_${z}`);
const used = new Map();
for (const tile of tiles) {
  const file = join(F, 'shape', `${tile}.json.gz`);
  if (!existsSync(file)) continue;
  for (const { facade } of Object.values(JSON.parse(gunzipSync(readFileSync(file))).buildings)) {
    if (!facade) continue;
    for (const name of [facade.preset, ...(facade.levels ?? []).map(l => l.preset)].filter(Boolean)) used.set(name, (used.get(name) ?? 0) + 1);
  }
}
const presets = [...used.keys()].sort();
const render = (...args) => spawnSync('node', [join(here, 'street-render.mjs'), ...args], { encoding: 'utf8', maxBuffer: 1 << 26, env: process.env });
const parse = (text, tag) => text.split('\n').filter(l => l.startsWith(tag + ' ')).map(l => l.split(' '));

const result = { v: 1, zone, run, checks: {}, verdict: null, items: [], images: [], usedFinishes: Object.fromEntries(used) };
let broken = false;
if (!presets.length) { result.checks.T6 = { ok: null, detail: '구역 설정에서 쓴 외벽 이름이 없다(shape가 아직 설정을 쓰지 않음)' }; result.checks.T7 = { ok: null, detail: '같음' }; }
else {
  const t6 = render(join(out, 't6'), 'T6', presets.join(',')), t7 = render(join(out, 't7'), 'T7', presets.join(','));
  if (t6.status === null || t7.status === null || /ERR|Error:/.test(t6.stderr + t7.stderr) && !t6.stdout.includes('T6 ')) broken = true;
  const six = parse(t6.stdout, 'T6').map(p => ({ item: p[1], ok: p.at(-1) === '통과', joints: +p[3], detail: p.slice(2).join(' ') }));
  const seven = parse(t7.stdout, 'T7').map(p => ({ item: p[1], ok: p.at(-1) === '통과', ratio: +p.at(-2), detail: p.slice(2).join(' ') }));
  result.checks.T6 = { ok: six.length === presets.length ? six.every(r => r.ok) : null, detail: `${six.filter(r => r.ok).length}/${presets.length}종 통과`, items: six };
  result.checks.T7 = { ok: seven.length === presets.length ? seven.every(r => r.ok) : null, detail: `${seven.filter(r => r.ok).length}/${presets.length}종 통과(0.7배 이상)`, items: seven };
  for (const r of six) result.items.push({ item: 'T6 ' + r.item, ok: r.ok });
  for (const r of seven) result.items.push({ item: 'T7 ' + r.item, ok: r.ok });
  for (const [dir, label] of [['t6', '3d'], ['t7', '3d']]) if (existsSync(join(out, dir))) for (const f of readdirSync(join(out, dir)).filter(n => n.endsWith('.png'))) result.images.push({ view: label, file: join(out, dir, f) });
}
// 같은 구도의 그림: 새 마감 거리(낮·해 질 녘·밤).
const pics = render(join(out, 'street'), 'A,D,G', 'close,far', 'day,dusk,night', 'array');
if (existsSync(join(out, 'street'))) for (const f of readdirSync(join(out, 'street')).filter(n => n.endsWith('.png'))) {
  const view = /dusk/.test(f) ? 'dusk' : /night/.test(f) ? 'night' : '3d';
  result.images.push({ view, file: join(out, 'street', f) });
}
void pics;
result.checks.T8 = { ok: null, detail: '판정은 agents의 판정 호출이 한다. 그림은 images에 있다.' };
result.verdict = null;
for (const target of [join(out, `${zone}.json`), join(F, 'run', 'sheets', `${zone}.json`)]) { mkdirSync(dirname(target), { recursive: true }); writeFileSync(target, JSON.stringify(result, null, 1)); }
console.log(zone, 'T6', result.checks.T6?.detail, '| T7', result.checks.T7?.detail, '| 그림', result.images.length);
process.exit(broken ? 1 : 0);
