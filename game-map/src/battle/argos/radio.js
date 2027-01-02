// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-문구)
// 방송. 시간표의 뉴스, 길을 간 만큼 나오는 뉴스, 장소·단계의 방송, 전투 무전을 한 번에 하나씩 띄운다.
// 순위는 말풍선과 짝인 방송, 뉴스, 단계 해설, 이어지는 타격 무전, 급한 전투 무전, 일반 전투 무전이다. 앞의 셋은 떠 있는 전투 무전을 닫고 들어간다.
// 플레이어가 부른 타격의 말풍선과 짝인 무전은 떠 있는 뉴스도 닫고 들어가고, 닫힌 뉴스는 그 뒤에 처음부터 다시 나온다.
import rules from './rules.json' with { type: 'json' };
import { letterPace } from '../../shared/copy/index.js';
import { remember } from '../copy/ticker.js';
import { aside, pen, read } from './phrases.js';
import { alongRoute, opening, returning, washington } from './tables.js';

// 글자를 다 찍은 방송이 머무는 가장 짧은 시간과, 한 글자마다 머무는 시간. 뉴스·장소·단계 방송은 다 읽을 때까지 둔다.
const shortestHold = 1600, reading = { combat: 22, broadcast: 60 };

function radioPages(view, now, active) {
  /** 장마다 글을 치고 머무는 시간을 그 장의 글자 수로 정한다. 신호가 끊기는 방송은 끝 장이 잡음으로 끝난다.
   * 적은 재생 시간은 글자 수대로 장에 나누고, 글자를 다 찍고 가장 짧게 머무는 시간보다 짧아지지 않는다. */
  function paginate(item, pages) {
    const { letter, glitch, noise, seconds } = item, letters = pages.reduce((sum, page) => sum + page.length, 0);
    let start = 0, before = 0;
    item.pages = pages.map((text, i) => {
      const typing = text.length * letter, last = i === pages.length - 1 && noise;
      const stay = seconds === undefined ? typing + (last || Math.max(shortestHold, text.length * (item.trigger ? reading.combat : reading.broadcast) * letterPace()))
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
  /** 글을 펴고, 네 줄을 넘으면 나눈 장으로 다시 맞춘다. */
  function show(item) {
    paginate(item, [item.text]);
    view.radioOpen(item.channel, item.text, pages => {
      if (active() !== item) return;
      paginate(item, pages);
      item.shown = -1;
      const passed = now() - item.at;
      type(item, item.glitch && passed >= item.glitchAt + item.glitch ? passed - item.glitch : passed);
    });
  }
  return { show, type };
}

export function argosRadio({ ticker, state, persist, random, view, now, combat, log, replies, story = true }) {
  const global = [];
  let newsStart = 0, nextNews = 0, lastGlobal = -Infinity, activeRadio, held, interrupt, series, silenced = false;
  const { show, type } = radioPages(view, now, () => activeRadio);
  /** 상황의 묶음에서 하나를 고른다. 이미 올랐거나 이번에 나왔으면 고르지 않는다. */
  function chooseRadio(situation) {
    if (!ticker.queued.has(situation) || state.heard.has(situation) || activeRadio?.slot === situation) return;
    for (let i = 0; i < global.length; i++) if (global[i].slot === situation) return;
    return ticker.choose(situation, random, state.said[situation]);
  }
  /** 말풍선이 따로 없는 방송은 방송 차례에 올린다. */
  function queueRadio(situation) {
    if (!story) return;
    const item = chooseRadio(situation);
    if (item) global.push(item);
  }
  /** 장소 기록의 방송은 그 말풍선이 열릴 때마다 함께 나간다. 들은 적이 있어도 짝을 거르지 않는다. */
  const tieRadio = situation => ticker.choose(situation, random, state.said[situation]);
  /** 떠 있는 것이 전투 무전이면 앞 순위에 자리를 내준다. 사용자가 부른 타격의 무전은 끝까지 들려준다. */
  const yields = () => activeRadio.trigger !== undefined && !activeRadio.words;
  /** 떠 있는 무전을 닫는다. 다 보인 것이 아니라 기록에 남기지 않는다. */
  function drop() {
    activeRadio = undefined;
    silenced = false;
    view.radioClose();
  }
  /** 말풍선 차례가 부른다. 떠 있는 전투 무전은 닫고 들어가고, 다른 방송이 떠 있으면 말풍선도 기다린다.
   * 방송 사이의 기본 간격은 두지 않고, 운영 화면에서 적은 간격은 지킨다. */
  const cue = item => () => {
    if (series || (activeRadio && !yields()) || held || combat.paired || (item.gap !== undefined && now() - lastGlobal < item.gap)) return false;
    if (activeRadio) drop();
    air(item);
    return true;
  };
  /** 한 방문의 연속 방송. 매 장의 읽는 시간이 끝나야 다음 채널을 열고, 후속 대화가 닫힐 때까지 다음 방송을 기다린다. */
  function sequence(situation, count) {
    const visit = { entries: ticker.queued.get(situation)?.slice(0, count) ?? [], index: 0, logged: false, done: false, released: false };
    return {
      cue() {
        if (series || (activeRadio && !yields()) || held || combat.paired) return false;
        if (activeRadio) drop();
        series = visit;
        advance();
        return true;
      },
      logged() { visit.logged = true; },
      ready: () => visit.done,
      release() {
        visit.released = true;
        if (series === visit && visit.done) series = undefined;
      },
    };
  }
  function advance() {
    while (series.index < series.entries.length) {
      const entry = series.entries[series.index++];
      if (ticker.playable(entry, null) && air({ ...entry, visit: series })) return;
    }
    series.done = true;
    if (series.released) series = undefined;
  }
  function hush() {
    if (!series) return;
    if (activeRadio?.visit === series) drop();
    if (held?.visit === series) held = undefined;
    series = undefined;
  }
  /** 들은 기록에서 뺀다. `least` 는 묶음에 있어야 하는 문구 수다. */
  function release(slots, least = 2) {
    for (let i = 0; i < slots.length; i++) {
      // 화면이 깨진 뒤에 닫은 워싱턴은 원문을 마저 들려줄 때까지 들은 기록에 둔다.
      if (slots[i] === washington && state.washingtonPending) continue;
      if (ticker.bundled(slots[i]) >= least) state.heard.delete(slots[i]);
    }
  }
  /** 이 작전에서 아직 내지 않은 뉴스다. */
  function awaits(item) {
    return item.slot ? !state.heard.has(item.slot) && ticker.bundled(item.slot) > 0 : ticker.playable(item, state.heard);
  }
  /** 시각이 된 뉴스가 있다. */
  function timely() {
    if (!story) return false;
    const { timeline } = ticker;
    while (nextNews < timeline.length) {
      const item = timeline[nextNews];
      if (item.id === washington && state.washingtonPending && !item.off) break;
      if (awaits(item)) break;
      nextNews++;
    }
    return nextNews < timeline.length && now() - newsStart >= timeline[nextNews].atSec * 1000;
  }
  /** 진행률에 닿은 뉴스가 있다. 빠르게 여러 지점을 지나도 방송 사이의 간격을 두고 하나씩 낸다. */
  function progressed() {
    if (!story) return false;
    const { progressTimeline } = ticker;
    while (state.nextProgressNews < progressTimeline.length && !awaits(progressTimeline[state.nextProgressNews])) state.nextProgressNews++;
    if (state.nextProgressNews >= progressTimeline.length) return false;
    const item = progressTimeline[state.nextProgressNews];
    const due = state.routeTotalM > 0 ? state.routeTravelledM / state.routeTotalM >= item.atProgress
      : item.atSec !== undefined && now() - newsStart >= item.atSec * 1000;
    return due && now() - lastGlobal >= (item.gap ?? rules.globalBroadcastCooldownMs);
  }
  /** 간격이 지난 단계 해설 가운데 앞 순위의 자리. 없으면 -1. */
  function staged() {
    let first = -1, priority = Infinity;
    for (let i = 0; i < global.length; i++) {
      const item = global[i], rank = item.priority ?? 4;
      if (now() - lastGlobal < (item.gap ?? rules.globalBroadcastCooldownMs)) continue;
      if (rank < priority) { first = i; priority = rank; }
    }
    return first;
  }
  const broadcastDue = () => timely() || progressed() || staged() >= 0;
  function takeRadio() {
    // 짝 무전이 말풍선을 기다리는 동안에는 새 방송을 열지 않는다.
    if (combat.paired) return combat.takePair();
    if (held) { const item = held; held = undefined; return item; }
    if (series) return;
    if (timely()) {
      const item = ticker.timeline[nextNews++];
      // 워싱턴은 화면이 깨진 뒤에 닫았으면 원문을 다시 들려준다.
      if (!item.slot || (item.id === washington && state.washingtonPending)) return item;
      return ticker.choose(item.slot, random, state.said[item.slot]);
    }
    if (progressed()) {
      const item = ticker.progressTimeline[state.nextProgressNews++];
      return item.slot ? ticker.choose(item.slot, random, state.said[item.slot]) : item;
    }
    const stage = staged();
    if (stage >= 0) return global.splice(stage, 1)[0];
    return combat.takeUrgent() ?? combat.take();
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
    // 워싱턴은 화면이 돌아온 순간에 이미 답한다. 방송을 끝내기 전 닫았다면 방송만 다시 들려준다.
    if (item.id === washington && state.washingtonPending) activeRadio.nameReplied = true;
    show(mine);
    if (words.log && !item.again) log.read(aside(() => [ticker.words(item)?.log ?? words.log], { urgent: true }));
    return true;
  }
  /** 기록 화면의 갈래. 시각과 진행률에 나오는 방송은 뉴스, 전투와 타격에 딸린 것은 전투 무전, 장소·물·단계의 방송은 작전 로그다. */
  const shelfOf = item => item.genre === 'news' || item.atSec !== undefined || item.atProgress !== undefined ? 'news' : item.trigger !== undefined ? 'radio' : 'log';
  /** 떠 있는 방송을 바꾼 언어로 잇는다. 찍은 만큼의 자리와 닫히는 시각은 그대로다. */
  function retell() {
    const item = activeRadio, words = item && (item.words ? read(item.words) : ticker.words(item));
    if (!item) return;
    if (!words) { drop(); if (item.visit && item.visit === series) advance(); return; }
    if (words.text === item.text) return;
    const typing = item.text.length * item.letter;
    item.channel = words.channel; item.text = words.text; item.corrupted = words.glitch; item.interrupt = words.interrupt;
    item.letter = typing / Math.max(1, words.text.length);
    item.seconds = item.end;
    item.shown = -1;
    silenced = false;
    show(item);
  }
  function stepRadio() {
    const { paired } = combat;
    if (paired && activeRadio && activeRadio.pair !== paired) {
      const item = combat.takePair();
      if (item) {
        if (activeRadio.trigger === undefined) held = { ...activeRadio, again: true };
        drop();
        air(item);
      }
    }
    if (interrupt && now() >= interrupt.at) { log.read(aside(interrupt.lines, { urgent: true })); interrupt = undefined; }
    // 뉴스와 단계 해설은 떠 있는 전투 무전을 닫고 들어가고, 급한 무전은 일반 전투 무전만 닫는다.
    if (activeRadio && yields() && now() - activeRadio.at < activeRadio.end && (broadcastDue() || (!activeRadio.override && combat.urgent()))) drop();
    if (!activeRadio && !air(takeRadio())) return;
    const item = activeRadio, elapsed = now() - item.at;
    if (elapsed >= item.end) {
      // 마지막 채널이 먼저 끝나면 기록의 마지막 장을 넘길 때까지 그대로 둔다.
      if (item.visit && !item.visit.logged && item.visit.index === item.visit.entries.length) return;
      const saveBroadcast = item.once;
      if (saveBroadcast) state.heard.add(item.slot ?? item.said ?? item.id);
      if (item.slot) remember(state.said[item.slot], item.id);
      if (item.id === washington) state.washingtonPending = false;
      if (replies.answer(item) || saveBroadcast || item.slot) persist();
      if (item.interrupt) interrupt = { at: now() + (item.interruptMs ?? 0), lines: () => ticker.words(item)?.interrupt ?? item.interrupt };
      activeRadio = undefined;
      view.record?.(shelfOf(item), item.channel + '\n' + item.text);
      view.radioClose();
      if (item.visit && item.visit === series) advance();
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
    queue: queueRadio, tie: tieRadio, step: stepRadio, retell, sequence, hush,
    /** 기록에 묶을 방송의 차례. 방송이 없으면 없다. */
    cue: item => item && cue(item),
    /** 이미 넘긴 조건의 방송은 들은 것으로 둔다. */
    skip(situation) { state.heard.add(situation); },
    /** 장소·단계 방송과 시작 뉴스를 다음 회차에 다시 낸다. */
    lap() { release(returning); release(opening); newsStart = now(); nextNews = 0; },
    /** 새로 고른 길이다. 달린 거리를 처음부터 재고, 진행률 뉴스를 처음부터 다시 낸다. */
    newRoute() { state.routeTravelledM = 0; state.nextProgressNews = 0; release(alongRoute, 1); },
    /** 남은 거리를 받으면 달린 거리에 더해 길 전체로 적는다. 같은 길을 다시 알려도 진행률은 그대로다. */
    measure(remaining) { state.routeTotalM = state.routeTravelledM + remaining; },
    drove(metres) { state.routeTravelledM += metres; },
    clear(fresh) {
      hush();
      if (fresh) {
        state.heard.clear(); state.washingtonPending = false;
        if (activeRadio) view.radioClose();
        activeRadio = held = interrupt = undefined;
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
