// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-기록)
// 장과 단계 방송. 들른 곳과 누적이 조건을 넘으면 장을 열고 방송을 올린다. 신림동 앞에서 빠진 장을 채우는 정찰 기록도 낸다.
import { argosCopy } from '../copy/argos.js';
import { fill, placeName } from '../../shared/copy/index.js';
import { placeItem, twoDigits } from './phrases.js';
import { euljiro, hongdae, milestones, park, places, reconChapters, reconTargets, sillim, stage1, stage2, stage3 } from './tables.js';

export function argosChapters({ state, persist, view, log, radio, unread }) {
  let insideRecon = false, reconQueued = false;
  const reached = stage => (stage.visited !== undefined && state.visited.size >= stage.visited)
    || (stage.drivenM !== undefined && state.driven >= stage.drivenM)
    || (stage.kills !== undefined && state.kills >= stage.kills)
    || (stage.loops !== undefined && state.loops >= stage.loops);
  /** 이미 넘긴 조건의 방송은 다시 내지 않는다. */
  function settle() {
    for (const stage of milestones) if (reached(stage)) radio.skip(stage.id);
  }
  const canFinish = () => state.scanned.has(euljiro) && state.scanned.has(hongdae);
  function addChapter(number, announce = true) {
    if (state.chapters.has(number)) return false;
    state.chapters.add(number);
    unread.filed(number);
    if (announce) log.unlock(number);
    view.unlock?.(number);
    return true;
  }
  function review() {
    if (state.scanned.has(euljiro)) addChapter(2);
    if (state.scanned.has(hongdae)) { addChapter(3); addChapter(4); }
    if (state.visited.has(park)) addChapter(5);
    let passes = 0;
    for (const id of state.visited) if (places.get(id).tier === 'PASS_THROUGH') passes++;
    if (passes >= 4) addChapter(6);
    if (passes >= 8) addChapter(7);
    if (state.reconPending && !reconQueued && reconChapters.every(number => state.chapters.has(number))) state.reconPending = false;
    if (!state.reconPending && state.scanned.has(sillim)) addChapter(8);
    if (state.empty.size >= 1) radio.queue(stage1);
    if (state.scanned.size >= 3) radio.queue(stage2);
    if (state.loops >= 2) radio.queue(stage3);
    for (const stage of milestones) if (reached(stage)) radio.queue(stage.id);
  }
  function approachSillim(metres) {
    if (!Number.isFinite(metres) || metres < 0) return;
    const inside = metres <= 1500;
    if (inside === insideRecon) return;
    insideRecon = inside;
    if (!inside || reconQueued || !canFinish()) return;
    const missing = reconChapters.filter(number => !state.chapters.has(number));
    if (!missing.length) return;
    const targets = reconTargets.filter(node => !state.visited.has(node.id));
    const N = missing.length, found = missing.map(number => number === 5 ? places.get(park) : targets.shift());
    const lines = () => {
      const { recon } = argosCopy();
      return [recon.header, fill(recon.gap, { N }), fill(recon.action, { N }), ...missing.flatMap((number, i) => [
        fill(recon.report, { NO: twoDigits(i + 1), PLACE: placeName(found[i].name) }), fill(recon.recovered, { NO: twoDigits(number) }),
      ]), recon.verdict];
    };
    reconQueued = state.reconPending = true;
    persist();
    log.push(placeItem(lines, undefined, () => {
      for (const number of missing) addChapter(number, false);
      reconQueued = state.reconPending = false;
      review();
      persist();
    }));
  }
  /** 누적이 조건을 막 넘었으면 단계 방송을 올린다. */
  function passed(name, before) {
    for (const stage of milestones) if (stage[name] !== undefined && before < stage[name] && reached(stage)) { radio.queue(stage.id); persist(); }
  }
  return {
    canFinish, settle, review, approachSillim, passed, open: addChapter,
    clear(fresh) { reconQueued = insideRecon = false; if (fresh) state.reconPending = false; },
  };
}
