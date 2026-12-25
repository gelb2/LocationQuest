// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#지도-전투)
// 방송. 시간표의 뉴스, 길을 간 만큼 나오는 뉴스, 장소·단계의 방송, 전투 무전을 한 번에 하나씩 띄운다.
import rules from './rules.json' with { type: 'json' };
import { letterPace } from '../../shared/copy/index.js';
import { remember } from '../copy/ticker.js';
import { aside, pen, read } from './phrases.js';
import { opening, returning, washington } from './tables.js';

// 글자를 다 찍은 방송이 머무는 가장 짧은 시간.
const shortestHold = 1600;

export function argosRadio({ ticker, state, persist, random, view, now, combat, log, replies }) {
  const global = [];
  let newsStart = 0, nextNews = 0, lastGlobal = -Infinity, activeRadio, interrupt, silenced = false;
  /** 상황의 묶음에서 하나를 고른다. 이미 올랐거나 이번에 나왔으면 고르지 않는다. */
  function chooseRadio(situation) {
    if (!ticker.queued.has(situation) || state.heard.has(situation) || activeRadio?.slot === situation) return;
    for (let i = 0; i < global.length; i++) if (global[i].slot === situation) return;
    return ticker.choose(situation, random, state.said[situation]);
  }
  /** 말풍선이 따로 없는 방송은 방송 차례에 올린다. */
  function queueRadio(situation) {
    const item = chooseRadio(situation);
    if (item) global.push(item);
  }
  /** 장소 기록의 방송은 그 말풍선이 열릴 때마다 함께 나간다. 들은 적이 있어도 짝을 거르지 않는다. */
  const tieRadio = situation => ticker.choose(situation, random, state.said[situation]);
  /** 말풍선 차례가 부른다. 앞 방송이 떠 있으면 말풍선도 기다리고, 그 방송이 닫히면 급한 전투 무전보다 먼저 나간다.
   * 방송 사이의 기본 간격은 두지 않고, 운영 화면에서 적은 간격은 지킨다. */
  const cue = item => () => {
    if (activeRadio || (item.gap !== undefined && now() - lastGlobal < item.gap)) return false;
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
  /** 장마다 글을 치고 머무는 시간을 그 장의 글자 수로 정한다. 신호가 끊기는 방송은 끝 장이 잡음으로 끝난다.
   * 적은 재생 시간은 글자 수대로 장에 나누고, 글자를 다 찍고 가장 짧게 머무는 시간보다 짧아지지 않는다. */
  function paginate(item, pages) {
    const { letter, glitch, noise, seconds } = item, letters = pages.reduce((sum, page) => sum + page.length, 0);
    let start = 0, before = 0;
    item.pages = pages.map((text, i) => {
      const typing = text.length * letter, last = i === pages.length - 1 && noise;
      const stay = seconds === undefined ? typing + (last || Math.max(shortestHold, text.length * 22 * letterPace()))
        : Math.max((seconds - glitch) * text.length / letters, typing + (last || shortestHold));
      const page = { text, start };
      // 화면은 글 전체의 55%를 친 자리에서 깨진다.
      const broken = letters * letter * .55 - before * letter;
      if (broken >= 0 && broken < typing) item.glitchAt = start + Math.floor(broken);
      start += stay;
      before += text.length;
      return page;
    });
    item.page = 0;
    item.end = start + glitch;
  }
  /** `typed` 만큼 지난 때의 장과 글자를 적는다. 채널 이름은 장이 넘어가도 그대로다. */
  function type(item, typed) {
    while (item.page < item.pages.length - 1 && typed >= item.pages[item.page + 1].start) { item.page++; item.shown = -1; }
    const { text, start } = item.pages[item.page], chars = Math.min(text.length, 1 + Math.floor((typed - start) / item.letter));
    if (chars !== item.shown && (item.shown < 0 || chars === text.length || now() - item.wrote >= pen)) { item.shown = chars; item.wrote = now(); view.radioText(text.slice(0, chars), '', text.slice(chars)); }
  }
  /** 방송 하나를 띄운다. 지금 언어에 그 문구가 없으면 띄우지 않는다. */
  function air(item) {
    const words = item && (item.words ? read(item.words) : ticker.words(item));
    // 순서를 기다리는 동안 그 문구가 없는 언어로 바꿨으면 지나간다.
    if (!words) return false;
    if (item.trigger) combat.aired(item);
    else lastGlobal = now();
    const { channel, text } = words;
    const noise = item.signalLost ? rules.signalLostNoiseMs : 0, glitch = item.glitchMs ?? 0;
    const mine = activeRadio = { ...item, channel, text, letter: 19 * letterPace(), glitch, corrupted: words.glitch, interrupt: words.interrupt, noise,
      callsArgos: words.named, at: now(), shown: -1 };
    paginate(mine, [text]);
    // 워싱턴은 화면이 돌아온 순간에 이미 답한다. 방송을 끝내기 전 닫았다면 방송만 다시 들려준다.
    if (item.id === washington && state.washingtonPending) activeRadio.nameReplied = true;
    view.radioOpen(channel, text, pages => {
      if (activeRadio !== mine) return;
      paginate(mine, pages);
      mine.shown = -1;
      type(mine, now() - mine.at);
    });
    if (words.log) log.read(aside(() => [ticker.words(item)?.log ?? words.log], { urgent: true }));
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
      if (item.interrupt) interrupt = { at: now() + (item.interruptMs ?? 0), lines: () => ticker.words(item)?.interrupt ?? item.interrupt };
      activeRadio = undefined;
      view.record?.(item.genre === 'news' ? 'news' : 'radio', item.channel + '\n' + item.text);
      view.radioClose();
      return;
    }
    const { glitchAt } = item;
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
      if (!silenced) { silenced = true; view.radioText(item.pages.at(-1).text, 'noise'); }
      return;
    }
    silenced = false;
    type(item, typed);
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
    clear(fresh) {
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
