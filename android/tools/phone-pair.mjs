// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 두 빌드를 휴대폰에서 번갈아 재며 견준다. 게임의 코드는 그대로 두고, `debug` 로 연 창구와 바깥에서 끼운 셈만 쓴다.
// node android/tools/phone-pair.mjs --name=이름 --a=빌드폴더 --b=빌드폴더 [--order=abba] [--seconds=60] [--settle=12] [--dist=185] [--pitch=.95] [--level=6] [--drive] [--cool=40] [--port=4642]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cool, findPage, openTab, quietly, running, sleep, warm, warmth } from './phone.mjs';
import { serveCheat } from '../../verification/cheat/serve.mjs';
import { dark, fpsShown, showFps } from '../../verification/fps-meter.mjs';

const args = process.argv.slice(2), value = name => args.find(arg => arg.startsWith('--' + name + '='))?.split('=')[1], number = (name, plain) => Number(value(name) ?? plain);
const name = value('name') ?? 'pair', out = resolve('.local-data/stress'), order = [...(value('order') ?? 'abba')], seconds = number('seconds', 60), port = number('port', 4642);
const scene = { dist: number('dist', 185), pitch: number('pitch', .95), level: number('level', 6), drive: args.includes('--drive') };
mkdirSync(out, { recursive: true });
const sides = {};
for (const side of new Set(order)) {
  const at = port + (side === 'a' ? 0 : 1), { server } = await serveCheat({ port: at, from: resolve(value(side)) }), missed = new Set();
  server.prependListener('request', ({ url }, answer) => answer.on('finish', () => { if (answer.statusCode >= 400) missed.add(answer.statusCode + ' ' + url); }));
  sides[side] = { server, missed, origin: `http://localhost:${at}` };
}
const origins = Object.values(sides).map(each => each.origin), errors = [];

/** 게임보다 먼저 돈다. 화면 갱신마다 그 장에 부른 함수의 시간을 더하고, 그리기 명령의 수를 센다. */
function counting() {
  const pair = window.__pair = { rows: undefined }, ask = window.requestAnimationFrame.bind(window), { prototype } = WebGL2RenderingContext;
  let row, seen, last, count = 0;
  for (const kind of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const plain = prototype[kind]; prototype[kind] = function (a, b, c, d, e, f) { count++; return plain.call(this, a, b, c, d, e, f); }; }
  // 그리기 부름은 three.js 의 render 안에서 보낸 시간이다. 안에서 다시 부르는 그리기는 한 번만 센다.
  pair.watch = renderer => { const plain = renderer.render; let depth = 0; renderer.render = function (...all) { const from = depth++ ? 0 : performance.now(); try { return plain.apply(this, all); } finally { if (!--depth && row) row.draw += performance.now() - from; } }; };
  window.requestAnimationFrame = work => ask(time => {
    if (!pair.rows) { last = undefined; return work(time); }
    if (seen !== time) { if (row) row.calls = count; count = 0; row = last === undefined ? undefined : { gap: time - last, work: 0, draw: 0, calls: 0 }; if (row) pair.rows.push(row); seen = last = time; }
    const own = row, from = performance.now();
    try { return work(time); } finally { if (own) own.work += performance.now() - from; }
  });
}
/** 장면을 세운다. 자리와 시점, 웨이브 단계를 두 빌드에 똑같이 준다. */
function stage({ dist, pitch, level, drive }) {
  const { field, late, renderer, game } = window.__battle, pair = window.__pair;
  pair.watch(renderer);
  field.lockDrive(!drive); if (drive) field.startAutomaticDrive();
  field.restartWaves(level);
  late.mainAutoAim = true;
  const look = () => { late.tgtDist = dist; late.tgtPitch = pitch; };
  look(); pair.herd = { n: 0, foes: 0, wrecks: 0, most: 0 };
  setInterval(() => { look(); if (!pair.rows) return; const { herd } = pair, foes = game.enemies.filter(enemy => enemy.alive).length; herd.n++; herd.foes += foes; herd.wrecks += game.crushedWrecks.length; herd.most = Math.max(herd.most, foes); }, 250);
  return { canvas: [renderer.domElement.width, renderer.domElement.height], wave: field.waves.number };
}
const tab = await openTab(origins, (method, params) => { if (method === 'Runtime.exceptionThrown') errors.push(String(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text).slice(0, 400)); });
const tenth = value => +value.toFixed(1), middle = (list, at) => list[Math.min(list.length - 1, Math.floor(list.length * at))];
function summed(rows) {
  const gaps = rows.map(row => row.gap).sort((x, y) => x - y), sum = key => rows.reduce((all, row) => all + row[key], 0), slow = gaps.slice(Math.floor(gaps.length * .95));
  return { frames: rows.length, fps: tenth(1000 * rows.length / sum('gap')), mean: tenth(sum('gap') / rows.length), median: tenth(middle(gaps, .5)), p95: tenth(middle(gaps, .95)), slow5: tenth(slow.reduce((all, gap) => all + gap, 0) / slow.length), max: tenth(gaps.at(-1)), over34: tenth(100 * gaps.filter(gap => gap > 34).length / gaps.length), over50: tenth(100 * gaps.filter(gap => gap > 50).length / gaps.length), work: tenth(sum('work') / rows.length), draw: tenth(sum('draw') / rows.length), calls: Math.round(sum('calls') / rows.length) };
}
async function once(side, turn) {
  const { origin } = sides[side], { read, send } = tab;
  await tab.before(`(${showFps})();(${quietly})();(${counting})()`); await tab.clear(origin);
  const began = Date.now();
  await send('Page.navigate', { url: `${origin}/game-map/index.html?city=seoul&view=3d&battle=1&light=day&debug&region=yongsan&at=37.566344,126.990997&clock=14:00&seed=2` });
  let ready;
  while (!ready && Date.now() - began < 150000) { await sleep(1000); ready = await read("Boolean(window.__battle?.game && window.__battle.field.clock > 1 && document.querySelector('#overlay')?.hidden)").catch(() => false); }
  if (!ready) throw new Error('전투가 150초 안에 열리지 않았습니다');
  const metered = async when => { if (!await read(`(${fpsShown})()`)) throw new Error(`${dark}: ${when}`); };
  await metered('재기 전');
  const loaded = Math.round((Date.now() - began) / 1000), set = await read(`(${stage})(${JSON.stringify(scene)})`);
  findPage();
  await sleep(number('settle', 12) * 1000);
  const heat = [warmth()];
  await read('void (window.__pair.rows = [])');
  for (let past = 0; past < seconds; past += 10) { const from = Date.now(); heat.push({ ...warmth(past), ...running() }); await sleep(Math.max(0, Math.min(10, seconds - past) * 1000 - (Date.now() - from))); }
  const { rows, herd } = await read('(() => { const { rows, herd } = window.__pair; window.__pair.rows = undefined; return { rows, herd }; })()');
  await metered('재는 동안');
  heat.push(warmth(seconds));
  const cores = {}; for (const { cores: list = [] } of heat) for (const core of list) cores[core] = (cores[core] ?? 0) + 1;
  const mhz = heat.map(each => each.mhz).filter(Boolean), found = { turn, side, loaded, ...set, ...summed(rows), foes: tenth(herd.foes / herd.n), most: herd.most, wrecks: tenth(herd.wrecks / herd.n), cores, mhz: Math.round(mhz.reduce((all, each) => all + each, 0) / mhz.length), ran: tenth(heat.filter(each => each.ran).reduce((all, each) => all + each.ran, 0) / mhz.length), from: heat[0], to: heat.at(-1), heat, rows };
  console.log(`${turn} ${side} ${found.fps}장 가운데 ${found.median} p95 ${found.p95} 계산 ${found.work} 그리기 부름 ${found.draw} 드로우콜 ${found.calls} 적 ${found.foes} 잔해 ${found.wrecks} 코어 ${JSON.stringify(cores)} ${found.mhz}MHz ${warm(found.from)} → ${warm(found.to)}`);
  return found;
}
const done = [];
let code = 0;
try {
  for (const [i, side] of order.entries()) {
    if (value('cool')) { await cool(number('cool', 40)); await tab.wake(); }
    done.push(await once(side, i + 1));
    writeFileSync(join(out, name + '.json'), JSON.stringify({ name, order, scene, seconds, a: value('a'), b: value('b'), runs: done, errors, missed: Object.fromEntries(Object.entries(sides).map(([side, { missed }]) => [side, [...missed]])) }));
  }
} catch (error) { console.error(error); code = 1; }
const row = each => `| ${each.turn} ${each.side} | ${each.fps} | ${each.median} | ${each.p95} | ${each.slow5} | ${each.max} | ${each.work} | ${each.draw} | ${each.calls} | ${each.foes} (${each.wrecks}) | ${Object.keys(each.cores).join('·')} ${each.mhz}MHz ${each.ran}% | ${each.from.battery}→${each.to.battery} / ${each.from.skin}→${each.to.skin} | ${each.to.cpuMax}/${each.to.gpuMax} |`;
console.log(['| 차례 | 초당 | 가운데 ms | p95 | 느린 5% 평균 | 최대 | 메인 스레드 계산 ms | 그중 그리기 부름 ms | 드로우콜 | 적 (잔해) | 메인 스레드 코어 | 배터리 / 표면 온도 | CPU/GPU 상한 |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |', ...done.map(row)].join('\n'));
for (const side of Object.keys(sides)) { const mine = done.filter(each => each.side === side), mean = key => tenth(mine.reduce((all, each) => all + each[key], 0) / mine.length); if (mine.length) console.log(side, '평균', mean('fps') + '장', '가운데', mean('median'), 'p95', mean('p95'), '계산', mean('work'), '그리기 부름', mean('draw'), '드로우콜', mean('calls')); }
if (errors.length) console.log('오류', errors.length, errors.slice(0, 3));
for (const [side, { missed }] of Object.entries(sides)) if (missed.size) console.log(side, '파일 없음', missed.size, [...missed].slice(0, 4).join(' '));
await tab.before(); await tab.close();
for (const { server } of Object.values(sides)) server.close();
process.exit(code);
