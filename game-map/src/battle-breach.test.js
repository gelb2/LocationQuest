// 정본: [수동 전술 지정 타격](../../design/BATTLE-CANON.md#수동-전술-지정-타격)
import './battle/copy/player.js';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { breachTally, charge, openBreach, strikes } from './battle/breach.js';
import { wireEnemyTargets } from './battle/enemy-target.js';
import { densest, iffSpoof, spoof } from './battle/iff-spoof.js';
import { createArgos } from './battle/argos/story.js';
import { battleStorage } from './shared/storage.js';
import { lands } from './battle/copy/ticker.js';
import { fill } from './shared/copy/index.js';
import { argos as ko } from './shared/copy/ko.js';
import { argos as en } from './shared/copy/en.js';
import { argos as ja } from './shared/copy/ja.js';
import { argos as de } from './shared/copy/de.js';

const packs = { ko, en, ja, de };
const original = readFileSync(new URL('./battle/argos/original/argos-breach.txt', import.meta.url), 'utf8');
const blankField = () => ({ clock: 0, stats: { breachUsed: breachTally(), breachKills: breachTally() } });
const full = breach => { for (let i = 0; i < 100; i++) breach.scan(); };

function disk() {
  const data = new Map();
  let writes = 0;
  return { data, get writes() { return writes; }, getItem: key => data.get(key) ?? null, setItem(key, value) { writes++; data.set(key, value); }, removeItem(key) { writes++; data.delete(key); } };
}

test('게이지는 격파·피해·스캔으로 차고 100에서 멈춘다', () => {
  const field = blankField(), breach = openBreach({ field });
  let want = 0;
  for (const [enemy, kind] of [[{ kind: 'heavy' }, 'heavy'], [{ kind: 'light' }, 'light'], [{ kind: 'air' }, 'air'], [{ kind: 'air', isJet: true }, 'jet']]) {
    breach.kill(enemy); want += charge.kill[kind];
    assert.equal(breach.gauge, want);
  }
  breach.damage(.5); want += charge.damage / 2;
  breach.scan(); want += charge.scan;
  assert.equal(breach.gauge, want);
  full(breach);
  assert.equal(breach.gauge, 100);
});

test('모자라거나 끼우지 않은 타격은 눌러도 아무 일이 없고, 눌러야만 나간다', () => {
  const field = blankField(), said = [], runs = [], breach = openBreach({ field, strike: name => said.push(name) });
  assert.deepEqual(strikes.map(({ name, cost }) => [name, cost]), [['escortDeploy', 35], ['iffSpoof', 50], ['cruiseSalvo', 25], ['rodsFromGod', 25], ['precisionStrike', 15]]);
  breach.install('iffSpoof', { run: () => { runs.push(1); } });
  breach.press(1);
  assert.deepEqual([runs.length, breach.gauge], [0, 0]);
  full(breach);
  for (let i = 0; i < 600; i++) { field.clock += .1; breach.step(); }
  assert.equal(runs.length, 0, '누르지 않았는데 나갔다');
  for (const i of [0, 2, 3]) { assert.equal(breach.built(i), false); breach.press(i); }
  assert.deepEqual([breach.gauge, said], [100, []]);
  breach.press(1);
  assert.deepEqual([runs.length, breach.gauge, said, field.stats.breachUsed.iffSpoof], [1, 50, ['iffSpoof'], 1]);
  breach.install('escortDeploy', { run: () => false });
  breach.press(0);
  assert.deepEqual([breach.gauge, field.stats.breachUsed.escortDeploy], [50, 0], '거절한 발동이 게이지를 썼다');
  breach.install('escortDeploy', { run: () => {}, left: () => 30 });
  breach.press(0);
  assert.equal(breach.gauge, 50, '발동 중인 타격은 다시 나가지 않는다');
  breach.install('escortDeploy', { run: () => {}, left: () => 30, again: true });
  breach.press(0);
  assert.equal(breach.gauge, 15, 'again 이면 발동 중에도 다시 나간다');
});

test('지면 조준은 같은 단추와 취소로 풀리고, 지면을 고르면 한 번 나간다', () => {
  const field = blankField(), points = [], breach = openBreach({ field });
  breach.install('rodsFromGod', { radius: 40, run: point => { points.push({ ...point }); } });
  full(breach);
  breach.press(3);
  assert.deepEqual([breach.aiming, breach.gauge], [3, 100]);
  breach.press(3);
  assert.equal(breach.aiming, -1);
  assert.equal(breach.cancel(), false);
  breach.press(3);
  assert.equal(breach.cancel(), true);
  assert.equal(breach.fire({ x: 1 }), false);
  breach.press(3);
  breach.fire({ x: 3, y: 1, z: 5 });
  breach.fire({ x: 9, y: 1, z: 9 });
  assert.deepEqual([points, breach.gauge, breach.aiming], [[{ x: 3, y: 1, z: 5 }], 75, -1]);
});

test('격파와 피해마다 저장소에 쓰지 않고 체크포인트에서 한 번 쓴다', () => {
  const store = disk(), records = battleStorage(store), field = blankField(), breach = openBreach({ field, records });
  breach.start(true);
  for (let frame = 0; frame < 3600; frame++) {
    if (frame % 30 === 0) breach.kill({ kind: 'light' });
    breach.damage(.001);
    breach.step();
  }
  assert.equal(store.writes, 0);
  records.flush();
  assert.equal(store.writes, 1);
  const again = openBreach({ field, records: battleStorage(store) });
  again.start(false);
  assert.equal(again.gauge, breach.gauge);
  again.start(true);
  assert.equal(again.gauge, 0);
  for (const broken of ['{', 'null', '{"gauge":"x"}', '{"other":1}']) {
    store.data.set('lq:breach', broken);
    const old = openBreach({ field, records: battleStorage(store) });
    old.start(false);
    assert.equal(old.gauge, 0);
  }
});

const unit = (kind, country, x, z, more) => ({ alive: true, kind, country, root: { position: { x, z } }, ...more });
test('반전한 전투기는 나라가 다른 지상군이 모인 곳을 고른다', () => {
  const tank = { x: 0, z: 0 }, alone = unit('heavy', 'USA', 20, 0), pair = [unit('light', 'GER', 90, 0), unit('heavy', 'GER', 96, 4)];
  const heli = unit('air', 'FRA', 30, 0), far = [unit('heavy', 'JPN', 400, 0), unit('heavy', 'JPN', 401, 0), unit('heavy', 'JPN', 402, 0)];
  const enemies = [alone, ...pair, heli, ...far];
  assert.ok(pair.includes(densest(enemies, tank, 'RUS')));
  assert.equal(densest(enemies, tank, 'GER'), alone);
  assert.equal(densest([alone], tank, 'USA'), alone);
  assert.equal(densest([heli, ...far], tank, 'RUS'), null);
});

function battle({ random, ground = [unit('heavy', 'KOR', 60, 0), unit('light', 'KOR', 64, 0), unit('light', 'USA', 0, 90)], room = 24, ready = () => true } = {}) {
  const field = blankField(), enemies = [...ground], calls = [], lines = [];
  field.unitAvailability = spec => ready(spec) ? undefined : 'pool';
  field.callJets = (spec, count) => {
    let sent = 0;
    while (sent < count && enemies.filter(e => e.alive).length < room) { sent++; enemies.push(unit('air', spec.country, 0, 0, { isJet: true, called: true, jetPhase: 'approach', jetProgress: -155, prey: action.target('jet', spec.country) })); }
    if (sent) calls.push({ at: field.clock, country: spec.country, sent });
    return sent;
  };
  let recalled = 0;
  field.recallJets = () => { recalled++; };
  const action = iffSpoof({ field, enemies, tank: { x: 0, z: 0 }, fleet: lands.map(country => ({ country })), random, radio: (line, jet, army) => lines.push({ at: field.clock, line, jet, army }) });
  const go = seconds => { for (let i = 0; i < seconds * 10; i++) { field.clock += .1; action.step(); for (const e of enemies) if (e.isJet && e.alive && e.jetProgress !== undefined) { e.jetProgress += 7.2; if (e.jetProgress > 255) { e.jetPhase = 'cooldown'; e.jetTimer = 14; } } } };
  return { field, enemies, action, calls, lines, go, get recalled() { return recalled; } };
}
const dice = seed => () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296;

test('반전은 45초 동안 이어지고 편대는 세 차례까지, 무전은 12~15초 간격으로 틀을 되풀이하지 않는다', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const run = battle({ random: dice(seed) });
    assert.equal(run.action.target('jet', 'KOR'), undefined);
    run.action.run();
    run.go(44.5);
    assert.ok(run.action.left() > 0 && run.field.spoofing());
    run.go(1);
    assert.deepEqual([run.action.left(), run.field.spoofing(), run.action.target('jet', 'KOR')], [0, false, undefined]);
    assert.ok(run.recalled > 0);
    assert.ok(run.calls.length >= 2 && run.calls.length <= 3, String(run.calls.length));
    for (const { sent } of run.calls) assert.equal(sent, spoof.group);
    assert.ok(run.lines.length >= 2 && run.lines.length <= 3);
    assert.ok(run.lines[0].at < .2, '첫 무전이 말풍선과 함께 나오지 않았다');
    assert.equal(new Set(run.lines.map(item => item.line)).size, run.lines.length);
    for (const [i, { at, jet, army }] of run.lines.entries()) {
      assert.notEqual(jet, army);
      assert.ok(lands.includes(jet) && lands.includes(army));
      if (i) assert.ok(at - run.lines[i - 1].at > 11.9 && at - run.lines[i - 1].at < 15.2);
    }
  }
});

test('지상군이 없거나 등장 상한이 차면 편대를 부르지 않고 전투기는 전차도 노리지 않는다', () => {
  const empty = battle({ random: dice(3), ground: [] });
  empty.action.run(); empty.go(20);
  assert.equal(empty.calls.length, 0);
  assert.equal(empty.action.target('jet', 'KOR'), null);
  const packed = battle({ random: dice(4), room: 3 });
  packed.action.run(); packed.go(20);
  assert.equal(packed.calls.length, 0);
  assert.equal(packed.enemies.length, 3);
  const unready = battle({ random: dice(5), ready: spec => spec.country === 'RUS' });
  unready.action.run(); unready.go(40);
  assert.ok(unready.calls.length && unready.calls.every(call => call.country === 'RUS'));
});

test('알림과 무전은 사용자 원문 그대로이고 네 언어가 여덟 나라를 모두 채운다', () => {
  const rows = original.split('IFF_SPOOF 50%\n')[1].split('\n\n')[0].split('\n').map(line => line.slice(2));
  assert.equal(ko.breach.notes.iffSpoof, rows[0]);
  const tags = { JET: '{JET_COUNTRY}', WING: '{JET_UNIT}', ARMY: '{GROUND_UNIT}' };
  assert.deepEqual(ko.breach.turned.map(([channel, text]) => `[${fill(channel, tags)}] ${fill(text, tags)}`), rows.slice(1));
  for (const [lang, { breach }] of Object.entries(packs)) for (const jet of lands) for (const army of lands) if (jet !== army) for (const [channel, text] of breach.turned) {
    const said = fill(channel + text, { JET: breach.countries[jet], WING: breach.jets[jet], ARMY: breach.armies[army] });
    assert.doesNotMatch(said, /[{}]|undefined/, lang);
  }
});

test('살보는 해상·지상 두 사건의 알림과 무전을 짝지어 네 언어로 싣는다', () => {
  const rows = original.split('CRUISE_SALVO 75%\n')[1].split('\n\n')[0].split('\n').map(line => line.slice(2));
  for (const [index, name] of ['cruiseSalvo', 'cruiseSalvoGround'].entries()) {
    assert.equal(ko.breach.notes[name], rows[index]);
    for (const { breach } of Object.values(packs)) {
      assert.match(breach.notes[name], /^Breach — .+/);
      assert.equal(breach.radio[name].length, 1);
      const [[channel, text]] = breach.radio[name];
      assert.ok(channel && text);
      if (breach === ko.breach) assert.equal(`[${channel}] ${text}`, rows[2 + index]);
      else assert.doesNotMatch(channel + text + breach.notes[name], /[가-힣]/);
    }
  }
});

test('발동 무전은 기다리던 무전보다 먼저 나오고 두 번 쌓이지 않는다', () => {
  let time = 0;
  const heard = [], talks = [];
  const view = { record() {}, logOpen() {}, logLine() {}, logText() {}, logClose() {}, talkText() {}, talkOpen: (_, page) => talks.push(page.text), radioOpen: channel => heard.push(channel), radioText() {}, radioClose() {} };
  const argos = createArgos({ random: () => 0, view });
  const until = end => { for (; time <= end; time += 50) argos.step(time); };
  until(100);
  argos.combat('AIR_KILL', 'USA');
  argos.notice(ko.breach.notes.iffSpoof);
  argos.strikeRadio([['가', '앞 무전']], {}, 'KOR', 'USA');
  argos.strikeRadio([['{ARMY}', '무전'], ['다', '다음 무전']], { ARMY: '나' }, 'RUS', 'USA');
  until(30000);
  assert.deepEqual(heard.slice(0, 2), ['나', '다']);
  assert.ok(!heard.includes('가'));
  assert.ok(talks.some(text => text.includes('피아식별 테이블 반전')));
});

test('적의 표적은 앞선 규칙의 답을 쓰고, 답이 없으면 플레이어 전차다', () => {
  const field = {}, prey = {}, escort = {}, asked = [];
  const stop = wireEnemyTargets(field, [kind => kind === 'jet' ? prey : undefined, (kind, _, by) => { asked.push(by ?? kind); return kind === 'air' ? null : kind === 'heavy' ? escort : undefined; }]);
  assert.equal(field.enemyTarget('jet', 'KOR'), prey);
  assert.equal(field.enemyTarget('air', 'KOR'), null);
  assert.equal(field.enemyTarget('heavy', 'KOR'), escort);
  assert.equal(field.enemyTarget('light', 'KOR', '쏜 적'), undefined);
  assert.deepEqual(asked, ['air', 'heavy', '쏜 적']);
  stop();
  assert.equal(field.enemyTarget, undefined);
});
