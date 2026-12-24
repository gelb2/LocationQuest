// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#지도-전투)
// 방송. 시간표의 뉴스, 길을 간 만큼 나오는 뉴스, 장소·단계의 방송, 전투 무전을 한 번에 하나씩 띄운다.
import rules from './rules.json' with { type: 'json' };
import { letterPace } from '../../shared/copy/index.js';
import { remember } from '../copy/ticker.js';
import { aside, pen } from './phrases.js';
import { opening, returning, washington } from './tables.js';

// 글자를 다 찍은 방송이 머무는 가장 짧은 시간.
const shortestHold = 1600;

export function argosRadio({ ticker, state, persist, random, view, now, combat, log, replies }) {
  const global = [];
  // 말풍선과 함께 나갈 방송의 상황. 말풍선이 열리기를 기다리는 동안 같은 상황을 다시 올리지 않는다.
  const tied = [];
  let newsStart = 0, nextNews = 0, lastGlobal = -Infinity, activeRadio, interrupt, silenced = false;
  /** 상황의 묶음에서 하나를 고른다. 이미 올랐거나 이번에 나왔으면 고르지 않는다. */
  function chooseRadio(situation) {
    if (!ticker.queued.has(situation) || state.heard.has(situation) || activeRadio?.slot === situation || tied.includes(situation)) return;
    for (let i = 0; i < global.length; i++) if (global[i].slot === situation) return;
    return ticker.choose(situation, random, state.said[situation]);
  }
  /** 말풍선이 따로 없는 방송은 방송 차례에 올린다. */
  function queueRadio(situation) {
    const item = chooseRadio(situation);
    if (item) global.push(item);
  }
  /** 장소·도하 기록의 방송은 그 말풍선이 열릴 때 함께 나간다. */
  function tieRadio(situation) {
    const item = chooseRadio(situation);
    if (item) tied.push(situation);
    return item;
  }
  /** 말풍선 차례가 부른다. 앞 방송이 떠 있으면 말풍선도 기다린다. 방송 사이의 기본 간격은 두지 않고, 운영 화면에서 적은 간격은 지킨다. */
  const cue = item => () => {
    if (activeRadio || combat.urgent() || (item.gap !== undefined && now() - lastGlobal < item.gap)) return false;
    const at = tied.indexOf(item.slot);
    if (at >= 0) tied.splice(at, 1);
    air(item);
    return true;
  };
  function release(slots) {
    for (let i = 0; i < slots.length; i++) {
      // 화면이 깨진 뒤에 닫은 워싱턴은 원문을 마저 들려줄 때까지 들은 기록에 둔다.
      if (slots[i] === washington && state.washingtonPending) continue;
      if (ticker.bundled(slots[i]) > 1) state.heard.delete(slots[i]);
    }
  }
  /** 이 작전에서 아직 내지 않은 뉴스다. */
  function awaits(item) {
    return item.slot ? !state.heard.has(item.slot) && ticker.bundled(item.slot) > 0 : ticker.playable(item, state.heard);
  }
  function takeRadio() {
    if (combat.urgent()) return combat.takeUrgent();
    const { timeline, progressTimeline } = ticker;
    while (nextNews < timeline.length) {
      const item = timeline[nextNews];
      if (item.id === washington && state.washingtonPending && !item.off) break;
      if (awaits(item)) break;
      nextNews++;
    }
    if (nextNews < timeline.length && now() - newsStart >= timeline[nextNews].atSec * 1000) {
      const item = timeline[nextNews++];
      // 워싱턴은 화면이 깨진 뒤에 닫았으면 원문을 다시 들려준다.
      if (!item.slot || (item.id === washington && state.washingtonPending)) return item;
      return ticker.choose(item.slot, random, state.said[item.slot]);
    }
    while (state.nextProgressNews < progressTimeline.length && !awaits(progressTimeline[state.nextProgressNews])) state.nextProgressNews++;
    if (state.nextProgressNews < progressTimeline.length) {
      const item = progressTimeline[state.nextProgressNews];
      const due = state.routeTotalM > 0 ? state.routeTravelledM / state.routeTotalM >= item.atProgress
        : item.atSec !== undefined && now() - newsStart >= item.atSec * 1000;
      // 빠르게 여러 지점을 지나도 방송 사이의 간격을 두고 하나씩 낸다.
      if (due && now() - lastGlobal >= (item.gap ?? rules.globalBroadcastCooldownMs)) {
        state.nextProgressNews++;
        return item.slot ? ticker.choose(item.slot, random, state.said[item.slot]) : item;
      }
    }
    if (global.length) {
      let first = -1, priority = Infinity;
      for (let i = 0; i < global.length; i++) {
        const item = global[i], rank = item.priority ?? 4;
        if (now() - lastGlobal < (item.gap ?? rules.globalBroadcastCooldownMs)) continue;
        if (rank < priority) { first = i; priority = rank; }
      }
      if (first >= 0) return global.splice(first, 1)[0];
    }
    return combat.take();
  }
  /** 방송 하나를 띄운다. 지금 언어에 그 문구가 없으면 띄우지 않는다. */
  function air(item) {
    const words = item && (item.words ?? ticker.words(item));
    // 순서를 기다리는 동안 그 문구가 없는 언어로 바꿨으면 지나간다.
    if (!words) return false;
    if (item.trigger) combat.aired(item);
    else lastGlobal = now();
    const { channel, text } = words;
    const letter = 19 * letterPace(), typing = text.length * letter, holding = Math.max(shortestHold, text.length * 22 * letterPace());
    const noise = item.signalLost ? rules.signalLostNoiseMs : 0, glitch = item.glitchMs ?? 0;
    // 적은 재생 시간은 글자를 다 찍고 가장 짧게 머무는 시간보다 짧아지지 않는다. 비우면 지금 시간이다.
    const end = item.seconds === undefined ? typing + glitch + (noise || holding) : Math.max(item.seconds, typing + glitch + (noise || shortestHold));
    activeRadio = { ...item, channel, text, letter, typing, glitch, corrupted: words.glitch, interrupt: words.interrupt, noise,
      callsArgos: words.named, end, at: now(), shown: -1 };
    // 워싱턴은 화면이 돌아온 순간에 이미 답한다. 방송을 끝내기 전 닫았다면 방송만 다시 들려준다.
    if (item.id === washington && state.washingtonPending) activeRadio.nameReplied = true;
    view.radioOpen(channel, text);
    if (words.log) log.read(aside([words.log], { urgent: true }));
    return true;
  }
  function stepRadio() {
    if (interrupt && now() >= interrupt.at) { log.read(aside(interrupt.lines, { urgent: true })); interrupt = undefined; }
    // 급한 무전은 떠 있는 일반 전투 무전만 닫고 들어간다. 닫은 무전은 다 보인 것이 아니라 기록에 남기지 않는다.
    if (activeRadio?.trigger && !activeRadio.override && now() - activeRadio.at < activeRadio.end && combat.urgent()) {
      activeRadio = undefined;
      silenced = false;
      view.radioClose();
    }
    if (!activeRadio && !air(takeRadio())) return;
    const item = activeRadio, elapsed = now() - item.at;
    if (elapsed >= item.end) {
      const saveBroadcast = item.once;
      if (saveBroadcast) state.heard.add(item.slot ?? item.said ?? item.id);
      if (item.slot) remember(state.said[item.slot], item.id);
      if (item.id === washington) state.washingtonPending = false;
      if (replies.answer(item) || saveBroadcast || item.slot) persist();
      if (item.interrupt) interrupt = { at: now() + (item.interruptMs ?? 0), lines: item.interrupt };
      activeRadio = undefined;
      view.record?.(item.genre === 'news' ? 'news' : 'radio', item.channel + '\n' + item.text);
      view.radioClose();
      return;
    }
    const glitchAt = Math.floor(item.typing * .55);
    let typed = elapsed;
    if (item.glitch && elapsed >= glitchAt) {
      if (elapsed < glitchAt + item.glitch) {
        if (item.shown !== -2) { item.shown = -2; view.radioText(item.corrupted, 'glitch'); }
        return;
      }
      typed -= item.glitch;
      if (item.id === washington && !item.nameReplied && replies.answer(item)) {
        state.heard.add(item.id);
        state.washingtonPending = true;
        persist();
      }
    }
    if (item.noise && typed >= item.end - item.glitch - item.noise) {
      if (!silenced) { silenced = true; view.radioText(item.text, 'noise'); }
      return;
    }
    silenced = false;
    const chars = Math.min(item.text.length, 1 + Math.floor(typed / item.letter));
    if (chars !== item.shown && (item.shown < 0 || chars === item.text.length || now() - item.wrote >= pen)) { item.shown = chars; item.wrote = now(); view.radioText(item.text.slice(0, chars), '', item.text.slice(chars)); }
  }
  return {
    queue: queueRadio, tie: tieRadio, step: stepRadio,
    /** 기록에 묶을 방송의 차례. 방송이 없으면 없다. */
    cue: item => item && cue(item),
    /** 이미 넘긴 조건의 방송은 들은 것으로 둔다. */
    skip(situation) { state.heard.add(situation); },
    /** 장소·단계 방송을 다음 회차에 다시 낸다. */
    lap() { release(returning); },
    /** 새로 고른 길이다. 달린 거리를 처음부터 잰다. */
    newRoute() { state.routeTravelledM = 0; state.nextProgressNews = 0; },
    /** 남은 거리를 받으면 달린 거리에 더해 길 전체로 적는다. 같은 길을 다시 알려도 진행률은 그대로다. */
    measure(remaining) { state.routeTotalM = state.routeTravelledM + remaining; },
    drove(metres) { state.routeTravelledM += metres; },
    hush() { tied.length = 0; },
    clear(fresh) {
      tied.length = 0;
      if (fresh) {
        state.heard.clear(); state.washingtonPending = false;
        if (activeRadio) view.radioClose();
        activeRadio = interrupt = undefined;
        global.length = 0;
        silenced = false;
        lastGlobal = -Infinity;
      } else {
        release(returning);
        release(opening);
      }
      newsStart = now(); nextNews = 0;
    },
  };
}
