// 정본: [치트 검증판](../../../design/BATTLE-CANON.md#치트-검증판)
// 극단시험의 단추 차례. 시점을 붙든 채 도구, 재생기, 큰 지도, 표적, 멈춤 화면과 열람 기록을 화면의 단추로 여닫고, 여닫는 순간과 열어 둔 동안을 따로 잰다. 멈춤 화면은 전투를 세우므로 그동안의 장은 전투의 값에 섞지 않는다.
import { doorNames, stopped } from './stress-judge.js';

/** 누른 뒤 `moment` 초를 여닫는 순간으로, 그 뒤 `held` 초를 열어 둔 동안으로 센다. 명령 메뉴는 화면이 바뀐 뒤 0.35초 안의 누름을 흘려보낸다(command-input.js). */
export const moment = .6, held = 1.2;

const targetLabel = '표적 바꾸는 순간', turnLabel = (id, open) => `${doorNames[id]} ${open ? '여는' : '닫는'} 순간`, stayLabel = id => id === 'pause' ? doorNames[id] : doorNames[id] + ' 연 동안';
/** 한 바퀴에서 재야 하는 구간. 기록은 멈춤 화면 안에서 연다. */
export const menuSections = [...Object.keys(doorNames).flatMap(id => [turnLabel(id, true), stayLabel(id), turnLabel(id, false)].map(name => ({ name, kind: ['pause', 'archive'].includes(id) ? stopped : '단추' }))), { name: targetLabel, kind: '단추' }];

/** `run(seconds, done)` 은 전투의 걸음을 돌리며 기다리고, `gate.rest` 는 멈춘 전투에서 기다린다. */
export function openMenus({ gate, acts, sections, run }) {
  const wait = seconds => gate.doorOpen('pause') ? gate.rest(seconds) : run(seconds), kindOf = id => id === 'pause' || gate.doorOpen('pause') ? stopped : '단추';
  /** 여닫는 단추를 한 번 누른다. */
  async function turn(id, open) {
    const label = turnLabel(id, open);
    sections.begin(label, kindOf(id), id === 'pause');
    const why = gate.turnDoor(id, open);
    acts.pressed(`${id}-${open ? 'open' : 'shut'}`, why);
    // 열거나 닫지 못했으면 그 장들은 이 구간이 아니다.
    if (why) sections.drop(label);
    await wait(moment);
    sections.end(label);
    return !why;
  }
  /** 연 채로 둔다. 도구를 편 동안에만 스킬 넷을 누른다. 다른 화면은 단추를 덮거나 전투를 멈춘다. */
  async function stay(id) {
    const label = stayLabel(id);
    sections.begin(label, kindOf(id));
    if (id === 'tools') { acts.checkKeys(); acts.hurry(); acts.skip.press = false; }
    await wait(held);
    acts.skip.press = true;
    sections.end(label);
  }
  /** 화면 하나를 여닫는다. 이미 열려 있으면 닫는 것부터 하고, 처음 모습으로 돌려놓는다. */
  async function door(id, inside) {
    const was = gate.doorOpen(id);
    if (was && !await turn(id, false)) return;
    if (!await turn(id, true)) return;
    await stay(id);
    await inside?.();
    if (!was) await turn(id, false);
  }
  /** 표적 단추로 주포의 적을 바꾼다. 건카메라는 락온한 적을 비추므로 비추는 적도 바뀐다. */
  async function target() {
    if (!await run(3, () => gate.otherTarget)) return;
    const label = targetLabel, was = gate.target;
    let moved = false;
    sections.begin(label, '단추');
    const why = gate.nextTarget();
    await run(moment, () => { moved ||= gate.target !== was; return false; });
    if (why || !moved) sections.drop(label); else sections.end(label);
    acts.pressed('target', why || (moved ? '' : '눌러도 그대로'));
  }
  return async () => {
    gate.eye.letGo();
    acts.skip.press = true;
    try {
      for (const id of ['tools', 'music', 'map']) await door(id);
      await target();
      await door('pause', () => door('archive'));
      gate.shutDoors();
    } finally { acts.skip.press = false; }
  };
}
