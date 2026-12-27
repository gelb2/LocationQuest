import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const run = (name, globals) => runInNewContext(readFileSync(new URL('../probe/' + name + '.js', import.meta.url), 'utf8'), globals);

function stage() {
  const events = [], shots = [];
  const probe = {
    run: work => work(probe), wait: async () => {}, draws: 0, errors: [], lost: 0,
    tell: async (event, info) => events.push({ event, info }),
    ask: async command => shots.push(command),
    until: async (name, test) => {
      for (let i = 0; i < 10; i++) {
        probe.draws++;
        const result = test();
        if (result) return result;
      }
      throw new Error(name);
    },
  };
  const weapons = ['main', 'pod', 'a', 'b', 'c', 'd', 'e', 'f'];
  const data = {
    owned: Object.fromEntries(weapons.map(id => [id, 5])), cheats: {}, helped: {}, errors: [], clock: 2,
    loadout: { one: null, two: null, three: null, four: null, five: null }, position: [0, 0],
  };
  const places = ['가', '나', '다', '라', '마'];
  const cheat = {
    catalog: () => ({ weapons, strikes: ['special'], places }),
    state: () => { data.clock += 2; return data; },
    async start({ cheats, loadout, place, round }) {
      if (round) throw new Error('다시 열기 ' + round);
      if (loadout) {
        assert.ok(!Object.values(loadout).some(id => id === 'main' || id === 'pod'));
        data.loadout = loadout;
      }
      data.position = [places.indexOf(place), 0];
      data.cheats = cheats;
      data.scrap = 1e7;
    },
  };
  const document = { querySelector: () => ({ hidden: true, click() {} }) };
  return { probe, data, cheat, events, shots, globals: { __probe: probe, window: { __lqCheat: cheat }, document, setInterval, clearInterval } };
}

test('치트 창구가 열린 뒤 저장 이름을 읽고 고정 장비를 뺀 부포를 다섯 곳에 끼운다', async () => {
  const { globals, events, shots } = stage();
  const stored = new Map();
  let waiting = true;
  const until = globals.__probe.until;
  globals.__probe.until = async (...args) => { const item = await until(...args); waiting = false; return item; };
  globals.sessionStorage = { getItem(key) { assert.ok(!waiting); return stored.get(key); }, setItem(key, value) { stored.set(key, value); } };
  await assert.rejects(run('moves', globals), /다시 열기 2/);
  assert.ok(stored.has('probe-moves'));
  assert.equal(events.filter(row => row.event === 'moved').length, 5);
  assert.equal(shots.length, 5);
});

test('화면을 다시 열면 완료 회차를 확인하고 결산 판에서 재출격한다', async () => {
  const { globals, data, events, shots } = stage();
  data.cheats = { arsenal: true, scrap: true };
  data.scrap = 1e7;
  globals.sessionStorage = { getItem: () => '1', removeItem() {} };
  globals.localStorage = { getItem: () => '{"count":2}' };
  let pressed = 0, listener;
  globals.addEventListener = (name, handler) => { if (name === 'lq:argos-resortie') listener = handler; };
  globals.document.body = { hasAttribute: () => pressed === 3 };
  globals.document.querySelector = selector => selector.includes(',') ? null : {
    hidden: true, getClientRects: () => [{}],
    click() {
      pressed++;
      if (selector.includes('debrief-go')) listener({ detail: { operation: { resortie: true, origin: { id: 'euljiro_3ga' } } } });
    },
  };
  await run('moves', globals);
  assert.equal(pressed, 3);
  assert.deepEqual(events.map(item => item.event), ['reloaded', 'round', 'moved', 'resortie', 'moved']);
  assert.deepEqual(shots, ['snapshot/round', 'snapshot/debrief', 'snapshot/resortie']);
  globals.localStorage.getItem = () => '{"count":0}';
  await assert.rejects(run('moves', globals), /회차/);
});

test('모두 돌리기가 끝나도 누락, 소리 미검사, 그리기 중단이나 실패가 있으면 거절한다', async () => {
  const { globals, cheat, events } = stage();
  const { weapons, strikes } = cheat.catalog();
  const rows = [...weapons, ...strikes, 'heaviest'].map(id => ({ id, verdict: '통과', calls: { most: 1 } }));
  const report = { complete: true, passed: true, missing: [], unheard: 0, rows };
  cheat.run = async () => cheat.report = report;
  await run('arsenal', globals);
  assert.equal(events.filter(row => row.event === 'item').length, rows.length);
  for (const problem of [{ passed: false }, { unheard: 1 }, { missing: ['a'] }, { rows: rows.slice(1) },
    { rows: rows.map(row => ({ ...row, calls: { most: 0 } })) }]) {
    cheat.run = async () => cheat.report = { ...report, ...problem };
    await assert.rejects(run('arsenal', globals), /모두 돌리기 실패/);
  }
});

test('탐색은 다섯 곳의 이름과 조각을 확인하고 가려진 목록 닫기 단추를 놓치지 않는다', async () => {
  const { globals, shots, events } = stage();
  const names = ['홍대', '남산', '잠실', '강남역·신논현', '노원구'];
  let position = 0, cover = false, loading = 0, seen = 0;
  globals.__probe.bareGround = () => {
    assert.equal(loading, 0);
    return ++seen % 2 ? [{ away: 650 }] : [];
  };
  const visible = { getClientRects: () => [{}], click() {} };
  const panel = { scrollHeight: 320, getBoundingClientRect: () => ({ top: 0, bottom: 180 }) };
  const close = { ...visible, closest: () => panel, contains: item => item === close,
    getBoundingClientRect: () => ({ top: 10, bottom: 40, width: 20, height: 30, x: 9, y: 10 }) };
  const rows = names.map((textContent, index) => ({ ...visible, textContent, scrollIntoView() {}, click() { position = index + 1; loading = 3; } }));
  globals.document = {
    body: { hasAttribute: () => false }, querySelectorAll: () => rows,
    elementFromPoint: () => cover ? panel : close,
    querySelector(key) {
      if (key === '#boot[data-error]') return null;
      if (key === '#overlay') return { hidden: loading > 0 ? (--loading, false) : true };
      if (key === '.place-name') return { ...visible, textContent: names[position - 1] };
      return key === '.place-close' ? close : visible;
    },
  };
  globals.window.__view = () => ({ target: [800 * position, 0, 0], built: 3, tiles: 3 });
  globals.window.__scene = { traverse: visit => visit({ userData: {} }) };
  await run('explore', globals);
  assert.deepEqual(events.filter(e => e.event === 'place' && e.info.ready).map(e => e.info.name), names);
  assert.equal(shots.length, 5);
  assert.equal(panel.scrollTop, panel.scrollHeight);
  assert.equal(seen, 10);
  assert.ok(events.filter(e => e.event === 'place').every(e => !e.info.covered && !e.info.bare.length));
  cover = true;
  await assert.rejects(run('explore', globals), /닫기 단추/);
});
