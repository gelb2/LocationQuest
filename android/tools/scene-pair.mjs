// USB로 이은 안드로이드 휴대폰의 시험용 탭 하나에서 두 판을 번갈아 재거나, 한 판의 함수별 시간을 뽑거나, 남은 벽의 재질만 바꿔 견준다.
// 재는 장면은 아이폰·아이패드와 같은 device-scene.js다. 앱을 다시 켜는 대신 페이지를 새로 연다.
// node android/tools/scene-pair.mjs <기록 폴더> <이름> pair <운영판=주소> <새판=주소> [--order=abba] [--seconds=12]
// node android/tools/scene-pair.mjs <기록 폴더> <이름> profile <이름=주소> [--scene='부순 뒤 탑뷰 주포 계속']
// node android/tools/scene-pair.mjs <기록 폴더> <이름> palette <이름=주소>
// 첫 화면의 단추로 들어간다. --before=이름,… 에는 첫 화면의 문이 없던 옛 판만 적고, 그 판은 전투 주소로 연다.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { enterBattle } from './enter.mjs';
import { findPage, openTab, quietly, running, sleep, warm, warmth } from './phone.mjs';

const args = process.argv.slice(2), option = (name, plain) => args.find(a => a.startsWith(`--${name}=`))?.slice(name.length + 3) ?? plain, [folder, label, what, ...sides] = args.filter(a => !a.startsWith('--')), pairs = sides.map(s => s.split('='));
const older = option('before', '').split(','), seconds = Number(option('seconds', 12)), skin = Number(option('skin', 40)), scene = readFileSync(new URL('../../verification/all-in-one/device-scene.js', import.meta.url), 'utf8'), errors = [], origins = pairs.map(([, origin]) => origin); mkdirSync(folder, { recursive: true });
const tab = await openTab(origins, (method, params) => { if (method === 'Runtime.exceptionThrown') errors.push(String(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text).slice(0, 300)); });
/** 시험용 탭을 빈 답에 세워 두고, 화면을 켠 채 식힌다. */
async function rest() {
  await tab.before(`(${quietly})()`); await tab.send('Page.navigate', { url: origins[0] + '/game-map/battle-prefetch.json' });
  for (const end = Date.now() + 300_000; Date.now() < end; await sleep(6000)) if (warmth().skin <= skin) break;
  console.log('식힌 뒤', warm(warmth()));
}
/** GPU 시간은 `gpu`일 때만 잰다. 타이머가 한 장을 무겁게 하므로 번갈아 잴 때는 쓰지 않는다. */
function timer() {
  const L = window.__beat = { rows: undefined, wait: [] }, raf = window.requestAnimationFrame.bind(window), open = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (k, o) { const gl = open.call(this, k, o); if (k === 'webgl2' && gl && !L.gl) { L.gl = gl; L.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2'); } return gl; };
  let row, seen; window.requestAnimationFrame = work => raf(time => {
    if (!L.rows || !L.ext) return work(time);
    if (seen !== time) { seen = time; L.rows.push(row = { t: time }); while (L.wait.length && L.gl.getQueryParameter(L.wait[0][0], L.gl.QUERY_RESULT_AVAILABLE)) { const [q, own] = L.wait.shift(); own.g = (own.g ?? 0) + L.gl.getQueryParameter(q, L.gl.QUERY_RESULT) / 1e6; L.gl.deleteQuery(q); } }
    const own = row, q = L.gl.createQuery(); L.gl.beginQuery(L.ext.TIME_ELAPSED_EXT, q); try { return work(time); } finally { L.gl.endQuery(L.ext.TIME_ELAPSED_EXT); L.wait.push([q, own]); }
  });
}
/** 판 하나를 연다. `run`이면 장면을 끝까지 돌며 말을 받아 적고, 구간이 바뀔 때마다 온도와 돈 코어를 적는다. */
async function open(origin, given, gpu) {
  await rest();
  const opened = await enterBattle(tab, origin, { before: `(${quietly})();${gpu ? `(${timer})();` : ''}window.lqRun=${JSON.stringify(given)};${scene};window.lqSaid=[]`, old: older.includes(pairs.find(each => each[1] === origin)[0]) });
  console.log('들어감', JSON.stringify(opened));
  await tab.read('void window.lqPair.run(window.lqRun, told => { window.lqTold = told; }, name => window.lqSaid.push(name))');
}
async function finish(device, hear = () => {}, limit = 330) {
  let heard = 0; const began = Date.now(), note = () => device.push({ at: (Date.now() - began) / 1000, heat: `${warmth().skin}도`, ...warmth(), ...running() });
  for (; Date.now() - began < limit * 1000; await sleep(1000)) {
    const [names, complete] = await tab.read('[window.lqSaid ?? [], Boolean(window.lqTold?.complete)]').catch(() => [[], false]);
    for (; heard < names.length; heard++) { if (!heard) findPage(); note(); hear(names[heard]); console.log('  ', ((Date.now() - began) / 1000).toFixed(0) + '초', names[heard], warm(device.at(-1))); }
    if (complete) break;
  }
  return await tab.read('window.lqTold');
}
let code = 0;
try {
  if (what === 'pair') {
    for (const [i, key] of [...option('order', 'abba')].entries()) {
      const [side, origin] = pairs[key === 'a' ? 0 : 1], device = [], before = errors.length; console.log(i + 1, side); await open(origin, { seconds, fell: 40 });
      const told = await finish(device), name = join(folder, `galaxy-${label}-${i + 1}-${side}`);
      if (told?.problem) { code = 1; console.log(i + 1, side, '재지 못함:', told.problem); }
      writeFileSync(name + '.json', JSON.stringify(told)); writeFileSync(name + '-app.json', JSON.stringify({ device, missing: [], lines: errors.slice(before).map(e => '0 error ' + e) }));
    }
  } else if (what === 'profile') {
    const [[side, origin]] = pairs, only = option('scene', '부순 뒤 탑뷰 주포 계속'), device = []; await open(origin, { seconds: 20, fell: 40, only });
    // 장면이 자리를 잡는 때를 부순 집의 수로 안다. 그 뒤 시점과 연기가 차는 9초를 기다렸다가 기록한다.
    for (const end = Date.now() + 200_000; Date.now() < end && !await tab.read('window.lqTold?.fell > 0').catch(() => false);) await sleep(500);
    await sleep(17000); await tab.send('Profiler.enable'); await tab.send('Profiler.setSamplingInterval', { interval: 500 }); await tab.send('Profiler.start'); await sleep(12000);
    const { result } = await tab.send('Profiler.stop'); const told = await finish(device); if (told?.problem) throw new Error(told.problem); writeFileSync(join(folder, `galaxy-${label}-${side}.cpuprofile`), JSON.stringify(result.profile)); console.log(side, JSON.stringify(told.phases));
  } else if (what === 'palette') {
    const [[side, origin]] = pairs, rows = [], ask = (f, g) => tab.read(`(${f})(${JSON.stringify(g ?? null)})`); await open(origin, { seconds: 1, fell: 40, only: '부순 뒤 탑뷰' }, true); const told = await finish([]); if (told?.problem) throw new Error(told.problem);
    const found = await ask(() => { const front = window.__battle.scene.getObjectByName('Ruin walls'); if (!front) return; const old = [...front.material], plain = old.find(m => !m.userData.skinned); window.__skin = on => { front.material = on ? old : old.map(m => m.userData.skinned ? plain : m); }; return { skinned: old.filter(m => m.userData.skinned).length, plain: Boolean(plain), gpu: Boolean(window.__beat.ext) }; });
    console.log('부순 집', told.fell, '벽 재질', JSON.stringify(found)); if (!found?.skinned || !found.plain) throw new Error('바꿀 벽 재질을 찾지 못했다');
    const eyes = JSON.parse(readFileSync(option('eyes'), 'utf8')).best, mean = v => v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined;
    for (const [name, eye] of [['부순 뒤 탑뷰', null], ['벽 앞 1', eyes[0].eye], ['벽 앞 2', eyes[1].eye]]) {
      await ask(eye => { window.__battle.eye = eye ?? undefined; }, eye); for (const on of [true, false]) { await ask(on => window.__skin(on), on); await sleep(1500); }
      for (const on of [true, false, false, true, true, false, false, true]) {
        await ask(on => window.__skin(on), on); await sleep(700);
        const got = await tab.read('(async () => { const L = window.__beat; L.rows = []; await new Promise(r => setTimeout(r, 5000)); const rows = L.rows; L.rows = undefined; await new Promise(r => setTimeout(r, 300)); return rows.map(r => [r.t, r.g]); })()'), gpu = got.map(r => r[1]).filter(Number.isFinite).sort((a, b) => a - b);
        rows.push({ scene: name, state: on ? '그대로' : '옛 팔레트', fps: 1000 * (got.length - 1) / (got.at(-1)[0] - got[0][0]), gpu: gpu[gpu.length >> 1], ...warmth() }); console.log(name, rows.at(-1).state, rows.at(-1).fps.toFixed(1) + '장', 'GPU', rows.at(-1).gpu?.toFixed(2), warm(rows.at(-1)));
      }
      const of = s => rows.filter(r => r.scene === name && r.state === s); console.log(`${name}: 그대로 ${mean(of('그대로').map(r => r.fps)).toFixed(1)}장 GPU ${mean(of('그대로').map(r => r.gpu).filter(Boolean))?.toFixed(2)}, 옛 팔레트 ${mean(of('옛 팔레트').map(r => r.fps)).toFixed(1)}장 GPU ${mean(of('옛 팔레트').map(r => r.gpu).filter(Boolean))?.toFixed(2)}`);
    }
    writeFileSync(join(folder, `galaxy-${label}-palette.json`), JSON.stringify(rows, null, 1));
  }
} catch (error) { code = 1; console.log('실패', String(error.stack ?? error).slice(0, 500)); }
if (errors.length) console.log('오류', errors.length, errors.slice(0, 3));
await tab.before().catch(() => {}); await tab.close(); process.exit(code || errors.length ? 1 : 0);
