// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 전투 화면의 치트 판. 누르는 곳은 모두 44px 이상이고 시스템 선택 줄과 알림창을 쓰지 않는다.
import { cheatNames, clocks, kindNames, lastLevel, SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG } from './gate.js';
import { steps as weaponWords } from './judge.js';
import { expected } from './sweep.js';
import { strikes } from '../battle/breach.js';
import { partKeys } from './parts/keys.js';
import './panel.css';

const slotNames = { turret_front: '포탑 앞', turret_left: '포탑 왼쪽', turret_rear: '포탑 뒤', hull_left: '차체 왼쪽', hull_right: '차체 오른쪽' };
const words = { ...weaponWords, aim: '조준', launch: '발동', land: '착탄', tally: '집계', turn: '목표 전환', wreck: '파괴', loadout: '부포', escort: '호위전차', wave: '웨이브', rods: '신의 지팡이', collapse: '붕괴' };
const make = (tag, props = {}, ...children) => { const element = Object.assign(document.createElement(tag), props); element.append(...children); return element; };

export function mountPanel({ gate, run, stop, turn, measure }) {
  const button = (text, press, props) => make('button', { type: 'button', textContent: text, onclick: press, ...props });
  const line = make('p', { className: 'cheat-line' }), table = make('div', { className: 'cheat-rows' });
  const say = text => { line.textContent = text; };
  const group = (name, ...children) => make('section', {}, make('h3', { textContent: name }), make('div', { className: 'cheat-keys' }, ...children));

  const toggles = Object.entries(cheatNames).map(([id, name]) => {
    const key = button(name, () => { gate.cheats({ [id]: !gate.on[id] }); refresh(); });
    key.dataset.cheat = id;
    return key;
  });
  const arms = SLOT_IDS.map(slot => {
    const key = button('', () => {
      // 누를 때마다 가진 부포를 차례로 끼운다. 마지막 다음은 빈 자리다.
      const list = [...SECONDARY_IDS.filter(id => gate.state().owned[id] > 0), null], now = gate.loadout()[slot];
      gate.choose(slot, list[(list.indexOf(now) + 1) % list.length]);
      refresh();
    });
    key.dataset.slot = slot;
    return key;
  });
  let kind = 'heavy', level = 1, round = 0;
  const kinds = Object.entries(kindNames).map(([id, name]) => { const key = button(name, () => { kind = id; refresh(); }); key.dataset.kind = id; return key; });
  const levelKey = button('', () => { level = level % lastLevel + 1; refresh(); }), roundKey = button('', () => { round = (round + 1) % 5; refresh(); });
  const called = (name, text) => button(text, () => {
    const { built, used, aimed } = gate.strike(name);
    if (!built) say(text + ' 미구현');
    else if (used) say(text + ' 발동');
    else if (aimed) say('쏠 지면을 누르세요');
    else if (name === 'cruiseSalvo' && gate.state().gauge >= strikes.find(s => s.name === name).cost) say('맞힐 적이 없습니다');
    else say('게이지가 모자랍니다');
  });
  const runKey = button('모두 돌리기', () => { if (runKey.dataset.running) { stop(); return; } runKey.dataset.running = '1'; runKey.textContent = '멈추기'; void run(); }, { className: 'cheat-run' });

  const parts = partKeys({ gate, turn, measure, stop, kit: { make, button, group, say } });
  const body = make('div', { className: 'cheat-body', hidden: true },
    make('header', {}, make('strong', { textContent: '치트 빌드' }), button('닫기', () => open(false))),
    runKey, line, table,
    group('켜고 끄기', ...toggles),
    group('부포 자리', ...arms),
    group('즉시 투입', called('escortDeploy', '호위전차 네 대'), called('iffSpoof', '피아식별 반전'), called('cruiseSalvo', '순항 미사일 살보'), called('rodsFromGod', '신의 지팡이')),
    group('적 부르기', ...kinds, ...[1, 4, 12].map(count => button(count + '기', () => say(kindNames[kind] + ' ' + gate.spawn(kind, count) + '기를 세웠습니다'))), button('모두 거두기', () => { gate.clear(); say('적을 거두고 웨이브를 멈췄습니다'); })),
    group('웨이브 단계', levelKey, button('시작', () => { gate.waves(level); say(level + '단계 웨이브를 시작했습니다'); })),
    group('회차', roundKey, button('적용하고 다시 열기', () => gate.round(round))),
    group('시각', ...Object.entries(clocks).map(([name, hour]) => button(name, () => { say(gate.clock(hour) ? name + ' ' + hour + '시로 옮겼습니다' : '시계가 아직 열리지 않았습니다'); }))),
    group('시작 위치', ...gate.places().map(({ name }) => button(name, () => { say(name + '(으)로 옮기는 중'); gate.move(name).then(() => say(name + ' 도착'), error => say(error.message)); }))),
    ...parts.sections,
  );
  const key = button('치트', () => open(body.hidden), { className: 'cheat-open' });
  const noted = make('output', { className: 'cheat-note' }), hud = make('div', { id: 'cheat-panel' }, key, body, noted);
  // 판을 다루는 손가락과 키는 전투에 닿지 않는다.
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'touchstart', 'touchmove', 'wheel', 'dblclick', 'contextmenu', 'keydown', 'keyup']) hud.addEventListener(type, event => event.stopPropagation(), { passive: true });
  hud.addEventListener('click', event => { event.stopPropagation(); if (event.detail) document.activeElement?.blur?.(); });
  document.getElementById('battle-hud').append(hud);

  function open(on) { body.hidden = !on; key.setAttribute('aria-expanded', String(on)); if (on) refresh(); }
  function refresh() {
    for (const each of toggles) each.setAttribute('aria-pressed', String(gate.on[each.dataset.cheat]));
    const loadout = gate.loadout();
    for (const each of arms) each.replaceChildren(make('small', { textContent: slotNames[each.dataset.slot] }), WEAPON_CATALOG[loadout[each.dataset.slot]]?.name ?? '비움');
    for (const each of kinds) each.setAttribute('aria-pressed', String(each.dataset.kind === kind));
    levelKey.textContent = level + '단계';
    roundKey.textContent = round + '회 클리어';
  }
  const drawn = new Map();
  function draw(row) {
    const { frame, seen, steps = {} } = row, missed = Object.keys(steps).filter(name => steps[name] === false).map(name => words[name] ?? name);
    const item = make('div', { className: 'cheat-row' },
      make('b', { textContent: row.name }), make('em', { textContent: row.verdict }),
      make('span', { textContent: frame.frames ? `중앙 ${frame.median} · 95% ${frame.p95}ms · 33ms 초과 ${frame.over33}/${frame.frames} · 계산 95% ${frame.work95}ms${row.extra?.mean == null ? '' : ` · 빈 거리보다 ${row.extra.mean > 0 ? '+' : ''}${row.extra.mean}ms`} · 드로우콜 ${row.calls.mean}` : '' }),
      make('span', { textContent: [missed.length && '빠진 단계: ' + missed.join(', '), Object.values(steps).includes(null) && '소리 미검사(소리가 허락되지 않음)', row.note, row.errors.length && '오류 ' + row.errors.length + '건: ' + row.errors[0].slice(0, 90), row.kind === 'weapon' && `발사 ${seen.fired} · 격파 ${Object.values(seen.kills).reduce((a, b) => a + b, 0)}`].filter(Boolean).join(' · ') }));
    item.dataset.verdict = row.verdict;
    return item;
  }
  /** 끄고 켠 차이. 줄인 시간이 클수록 그 항목이 무겁다. */
  const divided = ({ parts }) => make('div', { className: 'cheat-row' }, make('b', { textContent: '무거운 까닭 나누기' }), make('em', { textContent: '측정' }),
    ...parts.map(({ name, on, off, saved }) => make('span', { textContent: `${name} · 켬 ${on.mean}ms · 끔 ${off.mean}ms · 차이 ${saved.mean}ms · 드로우콜 차이 ${Math.round(saved.calls)}` })));
  refresh();
  return {
    show(report) {
      if (!report.rows.length && !report.base) { drawn.clear(); table.replaceChildren(); }
      for (const row of [report.base, ...report.rows]) if (row && !drawn.has(row.id)) { drawn.set(row.id, row); table.append(draw(row)); }
      if (report.breakdown && !drawn.has('breakdown')) { drawn.set('breakdown', report.breakdown); table.append(divided(report.breakdown)); }
      const { count } = report;
      say(report.complete ? `${report.passed ? '전체 통과' : '전체 통과 아님'} · 통과 ${count.통과} · 실패 ${count.실패} · 미검사 ${count.미검사} · 미구현 ${count.미구현}${report.unheard ? ` · 소리 미검사 ${report.unheard}` : ''}${report.stopped ? ' · ' + report.stopped : ''}`
        : `${Math.min(report.rows.length + 1, expected.length)}/${expected.length} · ${report.running?.name ?? '준비'} 검사 중`);
    },
    showParts: parts.show,
    /** 화면 아래의 한 줄. 재는 동안 지금 끈 것과 바퀴를 보인다. */
    note(text) { noted.textContent = text; },
    /** 치트 단추와 판을 치우거나 되돌린다. */
    away(on) { hud.hidden = on; },
    idle() { parts.idle(); delete runKey.dataset.running; runKey.textContent = '모두 돌리기'; refresh(); },
    close() { hud.remove(); },
  };
}
