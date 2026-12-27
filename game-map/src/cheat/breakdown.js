// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
import { shareOf } from './judge.js';

/** 가장 무거운 장면에서 하나씩 끄고 켜며 번갈아 잰다. 부포는 내리고, 나머지는 그리기에서만 뺀다.
 * `stand()` 는 장면을 세우고 끼운 부포를, `used()` 는 켜 둔 치트를 돌려준다. `feed()` 는 적이 모자라면 더 세운다. */
export async function divide({ gate, report, changed, stand, feed, used }) {
  report.running = { id: 'breakdown', name: '무거운 까닭 나누기' };
  changed(report);
  const failures = gate.errors.length;
  const five = await stand();
  const names = { escorts: '호위전차 그리기', guns: '부포 다섯 문', enemies: '적 그리기', effects: '폭발·연기 그리기', pieces: '탄·파편 그리기' };
  const spans = Object.fromEntries(Object.keys(names).map(id => [id, { on: [], off: [], hid: 0 }]));
  gate.startFrames();
  let taken;
  try {
    for (let turn = 0; turn < 2; turn++) for (const id of Object.keys(names)) for (const state of turn ? ['on', 'off'] : ['off', 'on']) {
      const dark = state === 'off';
      gate.fps.label({ lap: turn + 1, dist: gate.view.dist, off: dark ? [names[id]] : [] });
      if (id === 'guns') { if (dark) gate.only(undefined); else gate.mount(five); } else gate.hide(dark ? id : undefined);
      // 구간마다 신의 지팡이를 같은 때에 떨어뜨려 폭발의 양을 맞춘다. 바꾼 직후의 장은 뺀다.
      gate.strike('rodsFromGod', gate.block());
      await gate.until(() => { feed(); return false; }, .5);
      spans[id].hid = Math.max(spans[id].hid, gate.hideMore());
      report.running.state = id + '-' + state;
      const from = gate.frames;
      await gate.until(() => { feed(); return false; }, 3);
      spans[id][state].push([from, gate.frames]);
      if (dark && id === 'guns') gate.mount(five);
      gate.hide();
    }
  } finally { gate.hide(); taken = gate.stopFrames(); }
  const { gaps, works, draws, squads, calls } = taken, lists = { mean: gaps, work: works, draw: draws, squad: squads, calls };
  report.breakdown = { loadout: five, cheats: used(), errors: gate.errors.slice(failures), parts: Object.entries(names).map(([id, name]) => ({ id, name, hid: spans[id].hid, ...shareOf(spans[id].on, spans[id].off, lists) })) };
  changed(report);
}
