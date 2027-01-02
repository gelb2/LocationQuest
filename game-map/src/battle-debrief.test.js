// 정본: [루프 결산 리포트](../../design/BATTLE-CANON.md#루프-결산-리포트)
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// 화면·무기·모형만 격리한다. 격파와 주행을 세는 tally.js, 집계와 결산 판, 네 언어 문구는 실제 코드다.
const url = source => 'data:text/javascript,' + encodeURIComponent(source);
const stubs = new Map(Object.entries({
  '/src/late.js': 'export const late = { steeringPolicy: { linearVel: 8, vL: 8, vR: 8 } };',
  '/tank/hull.js': 'export const tankRoot = { position: { x: 0, y: 0, z: 0 }, rotation: { y: 0 } };',
  '/enemies/assets.js': 'export const enemies = [];',
  '/tank/modules.js': 'export const weaponModules = [];',
  '/weapons/guns.js': 'export function fireTurretMissilePod() {} export const podTarget = () => null;',
  '/field/hook.js': 'export const field = {};',
  '/navigation-pilot.js': 'export const navigationPilot = () => ({});',
}).map(([end, source]) => [end, url(source)]));
const fixture = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL?.endsWith('/battle/tally.js')) for (const [end, stub] of stubs) if (('/' + id).endsWith(end) || id === '.' + end) return { shortCircuit: true, url: stub };
    return next(id, context);
  },
});
await import('./shared/copy/language.fixture.js');
const { wireTally } = await import('./battle/tally.js');
const { field } = await import(stubs.get('/field/hook.js'));
const { tankRoot } = await import(stubs.get('/tank/hull.js'));
fixture.deregister();
const { clockText, loopTally, topKind, verdict } = await import('./battle/debrief.js');
const { mountDebrief } = await import('./battle/debrief-panel.js');
const { tapGuard } = await import('./battle/command-input.js');
const { exits } = await import('./battle/exits.js');
const { say, speak } = await import('./shared/copy/index.js');
const { argosCopy } = await import('./battle/copy/argos.js');

class Element extends EventTarget {
  children = []; dataset = {}; attrs = new Set(); open = false; hidden = false; textContent = '';
  append(...children) { for (const child of children) { child.parent = this; this.children.push(child); } }
  remove() { this.parent.children = this.parent.children.filter(node => node !== this); }
  setAttribute(key) { this.attrs.add(key); }
  hasAttribute(key) { return this.attrs.has(key); }
  removeAttribute(key) { this.attrs.delete(key); }
  toggleAttribute(key, on) { if (on) this.attrs.add(key); else this.attrs.delete(key); }
  show() { this.open = true; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  focus() {}
  blur() {}
  contains() { return false; }
  all() { return this.children.flatMap(child => [child, ...child.all()]); }
  querySelectorAll(selector) { return this.all().filter(node => selector === '[data-say]' && node.dataset.say); }
  /** 화면에 보이는 글. 감춘 칸은 뺀다. */
  words() { return this.hidden ? [] : [...(this.children.length ? [] : [String(this.textContent)]), ...this.children.flatMap(child => child.words())]; }
}
const page = new EventTarget();
Object.assign(globalThis, {
  document: { createElement: () => new Element(), getElementById: () => new Element(), querySelectorAll: () => [], body: new Element() },
  addEventListener: page.addEventListener.bind(page), dispatchEvent: page.dispatchEvent.bind(page),
});

/** 저장소를 여는 일과 적는 일을 모두 센다. */
const writes = [];
for (const name of ['localStorage', 'sessionStorage', 'indexedDB']) {
  const spy = new Proxy({}, { get: (_, key) => (...args) => { writes.push([name, key, args[0]]); return null; } });
  Object.defineProperty(globalThis, name, { configurable: true, get: () => spy });
}

function battle() {
  for (const key of Object.keys(field)) delete field[key];
  tankRoot.position.x = tankRoot.position.z = 0;
  Object.assign(field, { clock: 0, tick: 1, driven: () => false, land: () => 0, cellOf: () => [], note() {} });
  wireTally({ frame: { at: () => 'a' } });
  field.note = () => {};
  return {
    drive(metres, seconds) {
      // 한 걸음에 5m 넘게 움직인 것은 주행 거리에 넣지 않는다.
      for (let i = 0, steps = Math.ceil(metres / 4); i < steps; i++) { tankRoot.position.z += metres / steps; field.tick++; field.clock += seconds / steps; field.watch(); }
    },
    kill(count, kind, isJet = false) { for (let i = 0; i < count; i++) field.onKill({ kind, isJet, country: 'USA' }); },
    collapse(count) { for (let i = 0; i < count; i++) field.onCollapse({ h: 9 }); },
  };
}
const button = (dialog, say) => dialog.all().find(node => node.dataset.say === say);
/** `at` 은 누름을 가르는 시계다. 판이 뜬 뒤 0.35초 안의 누름은 앞 화면을 두 번 누른 것이다. */
function panel({ returning = false, plans = [{ id: 'long', label: '긴 길' }], armory, resortie, at } = {}) {
  const parent = new Element(), halts = [], sorties = [], leaves = [], soons = [];
  let closeArmory;
  const navigation = { plans, activePlan: 'long', returning, nextSortie: () => ({ plan: 'short' }) };
  const debrief = mountDebrief({ parent, field, navigation, halt: on => halts.push(on),
    armory: armory ?? (() => new Promise(done => { closeArmory = done; })), resortie: resortie ?? (operation => sorties.push(operation)),
    soon: to => soons.push(to), leave: (to, given) => leaves.push([to, given]), taps: at ? tapGuard(at) : { press() {}, changed() {}, accepts: () => true } });
  const [dialog] = parent.children;
  return { debrief, dialog, navigation, halts, sorties, leaves, soons, closeArmory: () => closeArmory(), parent };
}
const lap = () => page.dispatchEvent(Object.assign(new Event('lq:argos-loop'), { detail: { count: 1 } }));
const tick = () => new Promise(done => setImmediate(done));

test('격파·주행·시간·건물을 회차마다 0부터 세고, 보병은 0이며 스크랩은 격파 값을 더한다', () => {
  const game = battle(), tally = loopTally(field);
  game.drive(100, 12); game.kill(3, 'heavy'); game.kill(2, 'light'); game.kill(4, 'air'); game.kill(1, 'air', true); game.collapse(5);
  const first = tally.report('arrived');
  assert.deepEqual(first.killsByKind, { mbt: 3, ifv: 2, heli: 4, jet: 1, infantry: 0, total: 10 });
  assert.equal(first.buildingsDestroyed, 5);
  assert.ok(Math.abs(first.distanceM - 100) < 1e-9 && Math.abs(first.elapsedSec - 12) < 1e-9);
  // 중전차 3·장갑차 2·헬기 4·전투기 1의 노획 잔해.
  assert.equal(first.scrapEarned, 3 * 250 + 2 * 100 + 4 * 300 + 500);
  assert.deepEqual(first.breachUsed, { escortDeploy: 0, iffSpoof: 0, cruiseSalvo: 0, rodsFromGod: 0, precisionStrike: 0 });
  assert.equal(first.endReason, 'arrived');
  tally.open();
  const empty = tally.report('aborted');
  assert.equal(empty.killsByKind.total, 0);
  assert.equal(empty.distanceM + empty.elapsedSec + empty.buildingsDestroyed, 0);
  game.kill(2, 'heavy');
  assert.equal(tally.report('destroyed').killsByKind.mbt, 2);
  assert.equal(field.stats.kills.heavy, 5, '누적값은 그대로 둔다');
});

test('스크랩과 전략 타격은 field.stats 에 값이 생기면 그 회차만큼 읽는다', () => {
  battle();
  field.stats.scrapEarned = 40;
  field.stats.breachUsed = { escortDeploy: 1 };
  field.stats.breachKills = { escortDeploy: 2 };
  const tally = loopTally(field);
  field.stats.scrapEarned += 7;
  field.stats.breachUsed.escortDeploy++; field.stats.breachUsed.rodsFromGod = 1; field.stats.breachKills.rodsFromGod = 9;
  field.stats.breachUsed.precisionStrike = 2; field.stats.breachKills.precisionStrike = 4;
  const report = tally.report('arrived');
  assert.equal(report.scrapEarned, 7);
  assert.deepEqual(report.breachUsed, { escortDeploy: 1, iffSpoof: 0, cruiseSalvo: 0, rodsFromGod: 1, precisionStrike: 2 });
  assert.deepEqual(report.breachKills, { escortDeploy: 0, iffSpoof: 0, cruiseSalvo: 0, rodsFromGod: 9, precisionStrike: 4 });
});

test('첫 교전의 나라는 쏜 적의 것을 알리고, 우리 사격은 알리지 않는다', t => {
  const heard = [];
  field.argos = { engagement: country => heard.push(country) };
  t.after(() => { delete field.argos; });
  field.onShot('main', false);
  assert.deepEqual(heard, []);
  field.onShot('enemyShell', true, { country: 'KOR' });
  assert.deepEqual(heard, ['KOR']);
});

test('저장한 회차 값에서 이어 세고, 빠지거나 모르는 값이 있어도 기본값으로 센다', () => {
  const game = battle(), tally = loopTally(field);
  game.drive(40, 4); game.kill(2, 'heavy');
  const saved = JSON.parse(JSON.stringify(tally.checkpoint()));
  for (const value of [saved, {}, { killsByKind: null, distanceM: 'x', 새값: 1 }, null, 7]) {
    const next = battle(), resumed = loopTally(field);
    resumed.open(value);
    next.kill(1, 'heavy');
    assert.equal(resumed.report('arrived').killsByKind.mbt, value === saved ? 3 : 1);
  }
});

test('격파·붕괴·주행과 결산은 저장소를 한 번도 열지 않는다', () => {
  const game = battle(), { debrief, dialog } = panel();
  debrief.start({ fresh: true });
  game.drive(400, 60); game.kill(200, 'heavy'); game.kill(200, 'air', true); game.collapse(100);
  debrief.checkpoint();
  lap();
  debrief.abort('home');
  assert.ok(dialog.open);
  debrief.dispose();
  assert.deepEqual(writes, []);
});

test('신림동 도착의 판은 전투를 멈추지 않고, 다음 회차가 출발하면 닫히며 다시 0부터 센다', async () => {
  const game = battle(), { debrief, dialog, navigation, halts, sorties, closeArmory } = panel();
  debrief.start({ fresh: true });
  game.drive(1200, 130); game.kill(3, 'light');
  lap();
  assert.ok(dialog.open && !dialog.hasAttribute('data-modal'));
  assert.deepEqual(halts, []);
  assert.ok(dialog.words().includes('신림동 도착'));
  assert.ok(dialog.words().includes('긴 길 · 2:10 · 1.2km'));
  assert.ok(dialog.words().includes(argosCopy().debrief.arrived + ' ' + argosCopy().debrief.top.ifv));
  assert.equal(debrief.checkpoint().killsByKind.ifv, 0);
  // 무장고를 여는 동안만 멈추고 닫으면 잇는다.
  button(dialog, '무장고 이동').dispatchEvent(new Event('click'));
  assert.deepEqual(halts, [true]);
  closeArmory(); await tick();
  assert.deepEqual(halts, [true, false]);
  assert.ok(dialog.open);
  page.dispatchEvent(new Event('lq:argos-departed'));
  assert.ok(!dialog.open);
  assert.deepEqual(sorties, []);
  lap();
  button(dialog, '닫기').dispatchEvent(new Event('click'));
  assert.ok(!dialog.open);
  navigation.activePlan = undefined;
  lap();
  assert.ok(dialog.words().some(text => text.startsWith('직접 짜기 · ')));
  button(dialog, '재출격').dispatchEvent(new Event('click'));
  await tick();
  assert.ok(!dialog.open);
  assert.deepEqual(sorties, [{ plan: 'short' }]);
  debrief.dispose();
});

const press = (dialog, name) => button(dialog, name).dispatchEvent(new Event('click'));
const shown = dialog => dialog.all().filter(node => node.type === 'button' && !node.hidden).map(node => node.dataset.say);

test('멈춤 화면의 나가기는 결산에 무슨 일이 생기는지 한 줄과 닫기·고른 단추만 두고, 닫기는 전투와 세던 값을 그대로 둔다', () => {
  const game = battle(), { debrief, dialog, halts, leaves, parent } = panel({ returning: true });
  debrief.abort('home');
  assert.ok(!dialog.open, '전투를 켜기 전에는 판이 없다');
  debrief.start({ fresh: true });
  assert.deepEqual(Object.keys(exits), ['resortie', 'home']);
  debrief.abort('explore');
  assert.ok(!dialog.open && !halts.length, '전투에서 탐색으로 바로 나가는 길은 없다');
  game.kill(2, 'heavy');
  for (const [exit, { name, tells }] of Object.entries(exits)) {
    debrief.abort(exit);
    assert.ok(dialog.open && dialog.hasAttribute('data-modal') && parent.hasAttribute('data-debrief'), exit);
    assert.equal(halts.at(-1), true);
    assert.deepEqual(shown(dialog), ['닫기', name]);
    const words = dialog.words();
    for (const text of ['작전 중단', '0:00 · 0.0km', '2', argosCopy().debrief.aborted + ' ' + argosCopy().debrief.top.mbt, tells]) assert.ok(words.includes(text), exit + ': ' + text);
    page.dispatchEvent(new Event('lq:argos-departed'));
    assert.ok(dialog.open, '떠 있는 동안 회차가 출발해도 남는다');
    if (exit === 'home') dialog.dispatchEvent(new Event('cancel', { cancelable: true })); else press(dialog, '닫기');
    assert.ok(!dialog.open && !dialog.hasAttribute('data-modal') && !parent.hasAttribute('data-debrief'));
    assert.equal(halts.at(-1), false);
    assert.equal(debrief.checkpoint().killsByKind.mbt, 2, '닫으면 세던 회차를 이어 센다');
  }
  assert.deepEqual(leaves, []);
  // 도착의 판은 앞서 고른 나가기를 잊고 세 단추로 돌아온다.
  lap();
  assert.deepEqual(shown(dialog), ['무장고 이동', '재출격', '닫기']);
  assert.ok(!Object.values(exits).some(({ tells }) => dialog.words().includes(tells)));
  debrief.dispose();
  assert.equal(parent.children.length, 0);
});

test('고른 단추를 누르면 준비하는 동안 판이 남고, 화면이 바뀌기 앞서 닫히며, 열지 못하면 안내와 함께 돌아온다', () => {
  battle();
  const { debrief, dialog, halts, leaves } = panel(), missed = '탐색 지도를 열지 못했습니다. 다시 누르세요.';
  debrief.start({ fresh: true });
  debrief.abort('home');
  const go = button(dialog, '메인화면으로 나가기');
  press(dialog, '메인화면으로 나가기'); press(dialog, '메인화면으로 나가기'); press(dialog, '닫기');
  dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  assert.deepEqual([leaves.length, leaves[0][0], leaves[0][1].control], [1, 'home', go], '한 번만 나간다');
  assert.ok(dialog.open && go.hasAttribute('aria-busy') && halts.at(-1) === true, '여는 동안 판과 멈춤이 남는다');
  leaves[0][1].failed(missed);
  assert.ok(dialog.open && !go.hasAttribute('aria-busy') && dialog.words().includes(missed));
  press(dialog, '메인화면으로 나가기');
  leaves[1][1].over();
  assert.ok(!dialog.open);
  // 판이 닫힌 뒤에 실패하면 다시 띄운다.
  leaves[1][1].failed(missed);
  assert.ok(dialog.open && dialog.words().includes(missed) && halts.at(-1) === true);
  press(dialog, '닫기');
  debrief.abort('home');
  assert.ok(!dialog.words().includes(missed), '새 결산에는 안내가 남지 않는다');
  press(dialog, '메인화면으로 나가기');
  assert.equal(leaves[2][0], 'home');
  debrief.stop();
  assert.ok(!dialog.open && halts.at(-1) === false);
  leaves[2][1].failed(missed);
  assert.ok(!dialog.open, '전투가 끝났으면 판을 띄우지 않는다');
  debrief.dispose();
});

test('나가기의 판이 뜨면 지도에 알리고, 닫히면 거둔다. 도착의 판은 알리지 않는다', () => {
  battle();
  const { debrief, dialog, soons, leaves } = panel();
  debrief.start({ fresh: true });
  debrief.abort('home');
  assert.deepEqual(soons, ['home']);
  press(dialog, '닫기');
  assert.deepEqual(soons, ['home', undefined]);
  lap();
  assert.equal(soons.length, 2);
  debrief.abort('home');
  press(dialog, '메인화면으로 나가기');
  leaves[0][1].over();
  assert.deepEqual(soons.slice(2), ['home', undefined]);
  debrief.dispose();
});

test('판이 뜨자마자 들어온 두 번째 누름은 흘려보낸다', () => {
  battle();
  let now = 1000;
  const { debrief, dialog, leaves } = panel({ at: () => now });
  debrief.start({ fresh: true });
  debrief.abort('home');
  now += 200; press(dialog, '메인화면으로 나가기');
  assert.deepEqual(leaves, []);
  now += 200; press(dialog, '메인화면으로 나가기');
  assert.equal(leaves.length, 1);
  debrief.dispose();
});

/** 멈춤 화면이 부른 판의 재출격 단추. 도착의 판에 있는 같은 이름의 단추는 감춰져 있다. */
const sortie = dialog => dialog.all().findLast(node => node.dataset.say === '재출격');

test('다시 투입할 판이 떠 있거나 재출격을 여는 동안에만 다음 출발지를 붙들어 둔다', async () => {
  battle();
  const { debrief, dialog, navigation } = panel();
  debrief.start({ fresh: true });
  assert.equal(debrief.waiting, false);
  lap();
  assert.equal(debrief.waiting, true);
  page.dispatchEvent(new Event('lq:argos-departed'));
  assert.equal(debrief.waiting, false, '다음 회차가 달리기 시작하면 놓는다');
  debrief.abort('home');
  assert.equal(debrief.waiting, true, '메인화면에서 다시 투입할 출발지를 미리 짓는다');
  debrief.abort('resortie');
  assert.equal(debrief.waiting, true);
  button(dialog, '닫기').dispatchEvent(new Event('click'));
  assert.equal(debrief.waiting, false);
  debrief.abort('resortie');
  sortie(dialog).dispatchEvent(new Event('click'));
  assert.equal(debrief.waiting, true, '길을 찾는 동안에도 붙든다');
  await tick();
  assert.equal(debrief.waiting, true);
  debrief.start({ fresh: true });
  assert.equal(debrief.waiting, false);
  navigation.nextSortie = () => undefined;
  debrief.abort('resortie');
  sortie(dialog).dispatchEvent(new Event('click'));
  await tick();
  assert.ok(debrief.waiting && dialog.open, '다음 작전이 없으면 판으로 돌아온다');
  button(dialog, '닫기').dispatchEvent(new Event('click'));
  assert.equal(debrief.waiting, false);
  debrief.dispose();
});

test('회차가 없는 도시는 판 없이 바로 나가고, 진행은 누른 단추에 보인다', () => {
  battle();
  const { debrief, dialog, leaves } = panel({ plans: null }), control = {};
  debrief.start({ fresh: true });
  debrief.abort('explore', control);
  assert.deepEqual(leaves, []);
  debrief.abort('home', control);
  assert.ok(!dialog.open);
  assert.deepEqual(leaves, [['home', { control }]]);
  debrief.dispose();
});

test('세 종료 이유의 판과 결산 한 줄이 네 언어에서 그 언어로만 나온다', async () => {
  const hangul = /[가-힣]/;
  assert.equal(argosCopy().debrief.arrived, '표본 회수 경로 종단 도달. 저항 병력 처리 완료. 잔존 탄약 및 손상 데이터 아카이브.');
  assert.equal(argosCopy().debrief.destroyed, '차체 가동 한계 초과. 전투 기록 전송 후 예비 기체로 시퀀스 이관.');
  assert.equal(argosCopy().debrief.aborted, '운용자 수동 개입으로 주행 중단. 현재 구간 교전 로그만 보존.');
  const game = battle(), { debrief, dialog } = panel();
  field.stats.breachUsed = {}; field.stats.breachKills = {};
  debrief.start({ fresh: true });
  game.kill(4, 'air'); field.stats.breachUsed.cruiseSalvo = 2; field.stats.breachKills.cruiseSalvo = 6;
  lap();
  try {
    for (const tongue of ['ko', 'en', 'ja', 'de']) {
      await speak(tongue);
      const sentences = argosCopy().debrief, words = dialog.words();
      assert.ok(words.includes(say('신림동 도착')), tongue);
      assert.ok(words.includes(say('{N}회', { N: 2 })) && words.includes(say('격파 {N}', { N: 6 })), tongue);
      assert.ok(words.includes(sentences.arrived + (tongue === 'ja' ? '' : ' ') + sentences.top.heli), tongue);
      if (tongue !== 'ko') assert.deepEqual(words.filter(text => hangul.test(text)), [], tongue);
      for (const reason of ['arrived', 'destroyed', 'aborted']) for (const kind of ['mbt', 'ifv', 'heli', 'jet', 'buildings']) {
        const report = { endReason: reason, killsByKind: { mbt: 0, ifv: 0, heli: 0, jet: 0, infantry: 0, [kind]: 1 }, buildingsDestroyed: kind === 'buildings' ? 1 : 0 };
        const line = verdict(report, sentences);
        assert.ok(line.startsWith(sentences[reason]) && line.endsWith(sentences.top[kind]), tongue + reason + kind);
        assert.equal(hangul.test(line), tongue === 'ko');
      }
      for (const title of ['신림동 도착', '전차 완파', '작전 중단']) assert.equal(hangul.test(say(title)), tongue === 'ko');
    }
  } finally { await speak('ko'); debrief.dispose(); }
});

test('최다 전과는 표의 앞 갈래가 이기고 전과가 없으면 문장을 붙이지 않는다', () => {
  const kills = { mbt: 2, ifv: 2, heli: 0, jet: 0, infantry: 0 };
  assert.equal(topKind({ killsByKind: kills, buildingsDestroyed: 2 }), 'mbt');
  assert.equal(topKind({ killsByKind: kills, buildingsDestroyed: 3 }), 'buildings');
  const none = { endReason: 'aborted', killsByKind: { mbt: 0, ifv: 0, heli: 0, jet: 0, infantry: 0 }, buildingsDestroyed: 0 };
  assert.equal(verdict(none, argosCopy().debrief), argosCopy().debrief.aborted);
  assert.equal(clockText(3 * 3600 + 5 * 60 + 9), '3:05:09');
  assert.equal(clockText(9.9), '0:09');
});

test('다음 회차를 열지 못하면 같은 판이 안내와 함께 다시 뜨고, 재출격을 또 누를 수 있다', async t => {
  t.mock.method(console, 'error', () => {});
  const missed = '다음 회차를 열지 못했습니다. 다시 누르세요.';
  const press = (dialog, name) => button(dialog, name).dispatchEvent(new Event('click'));
  // 길을 못 찾음, 길 찾기가 거절됨, 지도가 다음 회차를 열지 못함.
  for (const [why, nextSortie, resortie] of [['길 없음', () => undefined], ['거절', () => Promise.reject(new Error('끊김'))], ['던짐', () => { throw new Error('끊김'); }], ['지도', () => ({ plan: 'short' }), (operation, failed) => failed()]]) {
    const game = battle(), { debrief, dialog, navigation, halts } = panel({ resortie });
    debrief.start({ fresh: true });
    game.kill(3, 'light');
    lap();
    const good = navigation.nextSortie;
    navigation.nextSortie = nextSortie;
    press(dialog, '재출격');
    await tick();
    assert.ok(dialog.open && !dialog.hasAttribute('data-modal'), why);
    assert.ok(dialog.words().includes(missed) && dialog.words().includes('신림동 도착') && dialog.words().includes('3'), why);
    assert.deepEqual(halts, [], why);
    navigation.nextSortie = good;
    press(dialog, '닫기');
    assert.equal(debrief.waiting, false, why);
    lap();
    assert.ok(!dialog.words().includes(missed), '새 결산에는 안내가 남지 않는다');
    debrief.dispose();
  }
});

test('멈춤 화면에서 부른 재출격이 실패하면 다시 멈추고, 닫으면 전투가 이어진다', async () => {
  battle();
  let failed;
  const { debrief, dialog, halts, parent } = panel({ resortie: (operation, fail) => { failed = fail; } });
  debrief.start({ fresh: true });
  debrief.abort('resortie');
  sortie(dialog).dispatchEvent(new Event('click'));
  assert.ok(dialog.open && dialog.hasAttribute('data-busy'), '길을 찾는 동안 판이 남는다');
  await tick();
  assert.ok(!dialog.open && halts.at(-1) === false);
  // 지도는 전투를 내려놓고 다시 켠 뒤에 실패를 알린다.
  debrief.stop();
  debrief.start();
  failed();
  assert.ok(dialog.open && dialog.hasAttribute('data-modal') && parent.hasAttribute('data-debrief'));
  assert.ok(dialog.words().includes('다음 회차를 열지 못했습니다. 다시 누르세요.'));
  assert.equal(halts.at(-1), true);
  button(dialog, '닫기').dispatchEvent(new Event('click'));
  assert.ok(!dialog.open && halts.at(-1) === false);
  // 새 회차가 이미 달리면 늦게 온 실패로 판을 띄우지 않는다.
  debrief.abort('resortie');
  sortie(dialog).dispatchEvent(new Event('click'));
  await tick();
  debrief.stop();
  debrief.start({ fresh: true });
  failed();
  assert.ok(!dialog.open && !debrief.waiting);
  assert.equal(halts.at(-1), false);
  debrief.dispose();
});

test('무장고를 열지 못하면 멈춘 전투를 잇는다', async t => {
  t.mock.method(console, 'error', () => {});
  for (const armory of [() => Promise.reject(new Error('끊김')), () => { throw new Error('끊김'); }]) {
    battle();
    const { debrief, dialog, halts } = panel({ armory });
    debrief.start({ fresh: true });
    lap();
    button(dialog, '무장고 이동').dispatchEvent(new Event('click'));
    await tick();
    assert.deepEqual(halts, [true, false]);
    debrief.dispose();
  }
});
