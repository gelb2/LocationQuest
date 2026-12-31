// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// USB로 이은 안드로이드 휴대폰의 크롬에서 극단시험을 돌린다. 시험용 탭 하나만 열고, 다른 탭의 주소와 제목은 읽지 않는다. 저장은 이 주소의 것만 지운다.
// node android/tools/stress-phone.mjs --name=gal-1 [--seconds=180] [--view=극단] [--parts=…] [--each=25] [--no-hide | --hide-notice] [--waves-only] [--cool=표면온도] [--port=4641] [--keep] [--before]
// 첫 화면의 단추로 들어간다. --before 는 첫 화면의 문이 없던 옛 판을 잴 때만 붙이고, 그 판은 전투 주소로 연다.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { enterBattle } from './enter.mjs';
import { adb, cool, findPage, front, home, openTab, quietly, running, sleep, warm, warmth } from './phone.mjs';
import { serveCheat } from '../../verification/cheat/serve.mjs';
import { stressSheet } from '../../verification/cheat/stress-sheet.mjs';

const args = process.argv.slice(2), value = name => args.find(arg => arg.startsWith('--' + name + '='))?.split('=')[1];
const name = value('name') ?? 'phone', out = resolve('.local-data/stress'), wanted = { seconds: Number(value('seconds')) || 180, view: value('view') ?? '극단', parts: value('parts')?.split(',') ?? [], each: Number(value('each')) || 25, partView: value('partView') ?? '탑뷰', hide: !args.includes('--no-hide'), feed: !args.includes('--waves-only') };
mkdirSync(out, { recursive: true });
const { server, port } = await serveCheat({ port: Number(value('port')) || 4641 }), origin = `http://localhost:${port}`;
const missed = new Set(), files = new Set(), outside = [], heat = [];
server.prependListener('request', ({ url }, answer) => answer.on('finish', () => { if (answer.statusCode < 400) files.add(decodeURIComponent(url.split('?')[0])); else missed.add(answer.statusCode + ' ' + url); }));
if (value('cool')) await cool(Number(value('cool')), Number(value('cool-wait')) || 400);
const tab = await openTab([origin], async (method, params) => {
  if (method === 'Runtime.exceptionThrown') outside.push(String(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text).slice(0, 400));
  if (method === 'Runtime.bindingCalled' && params.name === 'lqAway') {
    // 홈 화면으로 나갔다가 크롬으로 돌아온다. 화면은 찍지 않는다.
    home(); await sleep(Number(params.payload) * 1000);
    front(); await sleep(800);
    void read('window.lqBack?.()');
  }
});
const { read, send } = tab;
const before = `(${notice => { if (!notice) window.lqStressHide = seconds => new Promise(done => { window.lqBack = done; window.lqAway(String(seconds)); }); }})(${args.includes('--hide-notice')});(${quietly})()`;
let told;
const write = problem => { const whole = { 'FPS 표시': told?.['FPS 표시'], fps: told?.fps, engine: 'android', name, problem, ...told, missed: [...missed], outside, heat }; writeFileSync(join(out, name + '.json'), JSON.stringify(whole, null, 1)); writeFileSync(join(out, name + '.md'), stressSheet(whole)); writeFileSync(join(out, name + '-files.json'), JSON.stringify([...files].sort())); return whole; };
async function close(code) { await tab.before(); await tab.close(args.includes('--keep')); server.close(); process.exit(code); }
let code = 1;
try {
  await send('Runtime.addBinding', { name: 'lqAway' });
  const began = Date.now(), opened = await enterBattle(tab, origin, { before, old: args.includes('--before') });
  let ready;
  for (let i = 0; !ready && i < 60; i++) { if (i) await sleep(1000); ready = await read('Boolean(window.__lqCheat && window.__lqCheat.state().clock > 1)'); }
  if (!ready) throw new Error('치트 창구가 없습니다. 치트 빌드인지 확인하세요');
  findPage();
  heat.push(warmth());
  console.log('열림', Math.round((Date.now() - began) / 1000) + '초', JSON.stringify(opened), warm(heat[0]));
  await read(`void window.__lqCheat.runStress(${JSON.stringify(wanted)})`);
  const from = Date.now(), limit = (wanted.seconds + 90 + wanted.parts.length * (wanted.each * 1.6 + 20)) * 1500;
  for (let seen = 0; ;) {
    await sleep(2000);
    const now = await read('JSON.stringify(window.__lqCheat?.stress ?? null)');
    if (now) told = JSON.parse(now) ?? told;
    const n = (told?.windows.length ?? 0) + (told?.parts.length ?? 0);
    if (n > seen) { seen = n; heat.push({ ...warmth(Math.round((Date.now() - from) / 1000)), ...running() }); write('진행 중'); const last = told.parts.at(-1)?.frame ?? told.windows.at(-1); console.log(Math.round((Date.now() - from) / 1000) + '초', told.parts.at(-1)?.name ?? '극단', last.fps + '장', 'p95 ' + last.p95, '최대 ' + last.max, '그리기 부름 ' + last.draw, '드로우콜 ' + last.calls, warm(heat.at(-1))); }
    if (told?.complete) break;
    if (Date.now() - from > limit) throw new Error('제한 시간을 넘겼습니다');
  }
  const whole = write();
  console.log(stressSheet(whole));
  code = whole.passed && !missed.size && !outside.length ? 0 : 1;
} catch (error) { outside.push(String(error.message)); write('검사 실패'); console.error(error); }
await close(code);
