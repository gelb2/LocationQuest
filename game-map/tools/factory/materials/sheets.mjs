// 구역 시트 판정(실행기의 sheets 단계)에서 materials가 내는 값: T6(노멀 방향)과 T7(민무늬 벽) 숫자, 같은 구도 그림 목록.
//   node game-map/tools/factory/materials/sheets.mjs --zone <구역> --run <번호> --out <폴더>   (heavy.sh browser로 부른다)
// T6: 구역에서 쓴 외벽마다 빛을 좌우로 바꿔 찍어 줄눈 양옆 밝기차의 부호가 반대면 통과(street-render.mjs T6).
// T7: 6 m에서 창 없는 벽 밝기 표준편차가 광주 기준(같은 재료의 지금 팔레트로 같은 장면을 찍은 값)의 0.7배 이상이면 통과(street-render.mjs T7).
// T8과 W1은 통과를 정하지 않는다(ok = null): 사진·광주·우리 화면을 같은 구도로 놓은 그림(images)과 T6·T7 숫자까지만 낸다.
// 종료 코드 0 = 끝남(실패 항목이 있어도), 1 = 프로그램이 깨짐.
import { zoneTileIds } from '../zone-tiles.mjs';
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const { values: { zone, run = 'manual', out } } = parseArgs({ options: { zone: { type: 'string' }, run: { type: 'string' }, out: { type: 'string' } } });
if (!zone || /[/\\]/.test(zone) || !out) { console.error('--zone에 구역 이름과 --out에 폴더가 필요하다'); process.exit(1); }
const CACHE = process.env.FACTORY_CACHE ?? process.env.LQ_FACTORY_CACHE ?? join(here, '../../../.terrain-cache'), F = join(CACHE, 'seoul/factory');
mkdirSync(out, { recursive: true });

// 구역의 조각과 그 조각의 설정이 쓴 외벽 이름.
function usedFinishes() {
  const used = new Map();
  for (const tile of zoneTileIds(zone, join(CACHE, 'seoul/places'))) {
    const file = join(F, 'shape', `${tile}.json.gz`);
    if (!existsSync(file)) continue;
    for (const { facade } of Object.values(JSON.parse(gunzipSync(readFileSync(file))).buildings)) {
      if (!facade) continue;
      for (const name of [facade.preset, ...(facade.levels ?? []).map(l => l.preset)].filter(Boolean)) used.set(name, (used.get(name) ?? 0) + 1);
    }
  }
  return Object.fromEntries(used);
}
const result = { v: 1, zone, run, checks: {}, verdict: null, items: [], images: [], usedFinishes: {} };
// 같은 출력 폴더를 다른 구역도 쓴다. 이번 명령이 만든 그림만 보존한다.
const captures = mkdtempSync(join(resolve(out), 'sheets-'));
const scratch = join(captures, '.render');
function render(dir, ...args) {
  const child = spawnSync(process.execPath, [join(here, 'street-render.mjs'), join(scratch, dir), ...args], { encoding: 'utf8', maxBuffer: 1 << 26 });
  if (child.error) throw child.error;
  if (child.signal) throw Error(dir + ' 중단: ' + child.signal);
  if (/^ERR(?:ORS?)?\b|\b\w*Error:/m.test(child.stderr + '\n' + child.stdout)) {
    throw Error(dir + ' 촬영 오류: ' + (child.stderr || child.stdout).trim().slice(-500));
  }
  return child;
}

function image(dir, name, view = '3d') {
  const source = join(scratch, dir, name), file = join(captures, dir, name);
  const stat = lstatSync(source, { throwIfNoEntry: false });
  if (!stat?.isFile() || !stat.size) throw Error('그림 누락: ' + name);
  mkdirSync(dirname(file), { recursive: true });
  renameSync(source, file);
  result.images.push({ view, file });
}

function measure(tag, sides, presets) {
  const dir = tag.toLowerCase();
  const child = render(dir, tag, presets.join(','));
  const rows = child.stdout.split(/\r?\n/).filter(line => line.startsWith(tag + ' ')).map(line => line.trim().split(/\s+/));
  const seen = new Set(rows.map(p => p[1]));
  const metric = p => tag === 'T6' ? +p[3] : +p.at(-2);
  if (rows.length !== presets.length || !presets.every(preset => seen.has(preset))
      || rows.some(p => !Number.isFinite(metric(p)) || !['통과', '실패'].includes(p.at(-1)))) {
    throw Error(tag + ' 측정 결과 누락 또는 오류, 종료 코드 ' + child.status);
  }
  const items = rows.map(p => ({
    item: p[1], ok: p.at(-1) === '통과', detail: p.slice(2).join(' '),
    [tag === 'T6' ? 'joints' : 'ratio']: metric(p),
  }));
  // street-render의 1은 측정을 마쳤지만 기준 미달인 경우에도 나온다.
  const passed = items.filter(r => r.ok).length, ok = passed === presets.length;
  if (child.status !== (ok ? 0 : 1)) throw Error(tag + ' 측정과 종료 코드 불일치: ' + child.status);
  for (const preset of presets) for (const side of sides) image(dir, dir + '-' + preset + '-' + side + '.png');
  result.checks[tag] = { ok, detail: passed + '/' + presets.length + '종 통과' + (tag === 'T7' ? '(0.7배 이상)' : ''), items };
  for (const r of items) result.items.push({ item: tag + ' ' + r.item, ok: r.ok });
}

try {
  result.usedFinishes = usedFinishes();
  const presets = Object.keys(result.usedFinishes).sort();
  if (presets.length) {
    if (presets.some(id => !/^[\w-]+$/.test(id))) throw Error('구역 설정의 외벽 이름 오류');
    measure('T6', ['left', 'right'], presets);
    measure('T7', ['array', 'legacy'], presets);
  } else {
    result.checks.T6 = { ok: null, detail: '구역 설정에서 쓴 외벽 이름이 없다(shape가 아직 설정을 쓰지 않음)' };
    result.checks.T7 = { ok: null, detail: '같음' };
  }
  const buildings = ['A', 'D', 'G'], views = ['close', 'far'], times = ['day', 'dusk', 'night'];
  const pics = render('street', buildings.join(','), views.join(','), times.join(','), 'array');
  if (pics.status !== 0) throw Error('거리 촬영 종료 코드 ' + pics.status);
  for (const b of buildings) for (const view of views) for (const time of times) {
    image('street', ['array', b, view, time].join('-') + '.png', time === 'day' ? '3d' : time);
  }
  result.checks.T8 = { ok: null, detail: '판정은 agents의 판정 호출이 한다. 그림은 images에 있다.' };
  rmSync(scratch, { recursive: true, force: true });
} catch (error) {
  // 실행기는 실패해도 구역 JSON을 읽으므로 지난 그림과 통과 판정을 남기지 않는다.
  result.error = error.message;
  result.images = [];
  result.items = [];
  for (const tag of ['T6', 'T7', 'T8']) result.checks[tag] = { ok: null, detail: error.message };
  rmSync(captures, { recursive: true, force: true });
  console.error(zone, error.message);
  process.exitCode = 1;
}

for (const target of new Set([resolve(out, zone + '.json'), resolve(F, 'run', 'sheets', zone + '.json')])) {
  mkdirSync(dirname(target), { recursive: true });
  const temp = mkdtempSync(join(dirname(target), '.sheet-report-'));
  try {
    const file = join(temp, 'result.json');
    writeFileSync(file, JSON.stringify(result, null, 1));
    renameSync(file, target);
  } finally { rmSync(temp, { recursive: true, force: true }); }
}
console.log(zone, 'T6', result.checks.T6.detail, '| T7', result.checks.T7.detail, '| 그림', result.images.length);
