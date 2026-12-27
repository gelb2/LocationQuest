// 정본: [기여도 분해](../../../../design/BATTLE-CANON.md#기여도-분해)
// 치트 창의 단추 묶음: 그리는 것 끄기, 기여도 재기, 이펙트 계속 넣기. 창의 모양과 단추는 panel.js 의 것을 쓴다.
import { overlaps, switches, thirteen } from './kinds.js';
import { pours } from './pour.js';
import { partViews } from './run.js';

(globalThis.__lqCheatParts ??= new Set()).add('lq-cheat:keys');
const signed = value => value === null || value === undefined ? '-' : (value > 0 ? '+' : '') + value;

/** `turn(ids)` 는 끌 것을 정하고 지금 꺼진 것을 돌려준다. `measure(조건)` 은 재기 시작한다. `kit` 은 창이 쓰는 단추와 묶음, 한 줄 알림이다. */
export function partKeys({ gate, turn, measure, stop, kit: { make, button, group, say } }) {
  const off = new Set(), names = Object.keys(partViews);
  let view = names[0], adding = false;
  /** 끌 것을 바꾼다. 재는 동안에는 받지 않고 까닭을 알린다. */
  function flip(ids) {
    try { turn(ids); } catch (error) { say(error.message); return false; }
    off.clear(); for (const id of ids) off.add(id);
    refresh();
    return true;
  }
  const toggled = (list, id) => list.includes(id) ? list.filter(each => each !== id) : [...list, id];
  const keys = switches.map(({ id, name }) => {
    const key = button(name, () => flip(toggled([...off], id)));
    key.dataset.part = id;
    return key;
  });
  const pourKeys = Object.entries(pours).map(([id, { name }]) => {
    const key = button(name, () => { const wanted = toggled(gate.pouring, id), now = gate.pour(wanted); if (now.length < wanted.length) say(name + ' 이 판에는 없음'); refresh(); });
    key.dataset.pour = id;
    return key;
  });
  const table = make('div', { className: 'cheat-rows' });
  const viewKey = button('', () => { view = names[(names.indexOf(view) + 1) % names.length]; refresh(); }), addKey = button('하나씩 넣기도 재기', () => { adding = !adding; refresh(); });
  const start = items => {
    const twice = overlaps(items);
    if (twice.length) { say('같은 것을 두 번 끄는 항목이 있습니다: ' + twice.map(pair => pair.join('와 ')).join(', ')); return; }
    if (flip([])) void measure({ items, view, adding, pour: gate.pouring });
  };
  const runKey = button('열세 항목 재기', () => { if (runKey.dataset.running) stop(); else start(thirteen); }, { className: 'cheat-run' });
  const someKey = button('끈 항목만 재기', () => { if (off.size) start([...off]); else say('잴 항목을 먼저 끄세요'); });
  function refresh() {
    for (const key of keys) key.setAttribute('aria-pressed', String(off.has(key.dataset.part)));
    for (const key of pourKeys) key.setAttribute('aria-pressed', String(gate.pouring.includes(key.dataset.pour)));
    addKey.setAttribute('aria-pressed', String(adding));
    viewKey.textContent = '시점 ' + view;
  }
  refresh();
  return {
    refresh,
    sections: [
      group('그리는 것 끄기', ...keys.slice(0, thirteen.length), button('모두 켜기', () => flip([]))),
      group('하나씩 끄기', ...keys.slice(thirteen.length)),
      group('기여도 재기', runKey, someKey, viewKey, addKey),
      table,
      group('이펙트 계속 넣기', ...pourKeys),
    ],
    /** 재는 동안의 알림과, 다 잰 뒤의 순위. */
    show(report) {
      runKey.dataset.running = '1'; runKey.textContent = '멈추기';
      if (!report.complete) { say('기여도 재는 중 · ' + (report.now ?? '준비') + ' · ' + report.spans.length + '구간'); return; }
      say(report.problem ?? report.stopped ?? `모두 켬 ${report.baseline.mean}ms · 막힌 곳 ${report.bound} · R² ${report.fit.r2 ?? '-'} · 주기에 닿은 구간 ${report.fit.capped}`);
      table.replaceChildren(...report.rows.map(({ rank, name, state, fit, delta }) => make('div', { className: 'cheat-row' },
        make('b', { textContent: (rank ? rank + '. ' : '') + name }), make('em', { textContent: rank ? signed(fit.ms) + 'ms' : state }),
        make('span', { textContent: fit ? `95% 구간 ${fit.low}~${fit.high}ms · 하나만 끔 ${signed(delta.mean)}ms · 드로우콜 ${signed(delta.calls)}` : '' }))));
    },
    idle() { delete runKey.dataset.running; runKey.textContent = '열세 항목 재기'; refresh(); },
  };
}
