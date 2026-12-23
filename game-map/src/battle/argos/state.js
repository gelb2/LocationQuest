import rules from './rules.json' with { type: 'json' };
import { epsg5186 } from '../../mapped/tile-index.js';
import { argosCopy, argosLine } from '../copy/argos.js';
import { fill, letterPace, placeName } from '../copy/index.js';
import { layPages, layTalk, talkRecord, talkTrack } from './talk.js';

export const places = new Map(rules.places.map(node => [node.id, node]));
const sillim = 'sillim_dong', park = 'han_river_park', [euljiro, hongdae] = rules.places.map(node => node.id);
export const sillimCenter = places.get(sillim).coords;
const projected = ({ lng, lat }) => epsg5186(lng, lat);
const [sillimEast, sillimNorth] = projected(sillimCenter);
const reconTargets = rules.places.filter(node => node.tier === 'PASS_THROUGH').map(node => {
  const [east, north] = projected(node.coords);
  return { node, distance: (east - sillimEast) ** 2 + (north - sillimNorth) ** 2 };
}).sort((a, b) => b.distance - a.distance).map(({ node }) => node);
const districts = new Set(rules.empty.districts);
const { news, stages } = rules;
const linked = new Map(rules.linked.map(item => [item.id, item]));
const washington = 'NEWS_INTRO_WASHINGTON';
const combat = new Map(rules.combat.map(item => [item.trigger, item]));
const broadcasts = new Set([...linked.keys(), ...news.map(item => item.id), ...stages.map(item => item.id)]);
const key = 'lq:argos', version = 1;

const valid = (values, allowed) => new Set(Array.isArray(values) ? values.filter(value => allowed.has(value)) : []);
const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const chapterNumbers = new Set(Array.from({ length: 11 }, (_, i) => i + 1));
const returnChapters = [9, 10, 11];
// 글자를 다시 적을 때마다 겹친 층을 새로 칠한다. 두 장면에 한 번만 적는다.
const pen = 30;
const reconChapters = [5, 6, 7], earlyRadio = 'RADIO_SILLIM_EARLY';
const twoDigits = number => String(number).padStart(2, '0');
const unlockLine = number => argosLine('unlocked', { NO: number === 11 ? argosCopy().lines.epilogue : twoDigits(number) });
function reentryLines(count) {
  const lines = argosCopy().visits[Math.min(3, count) - 1];
  return count < 3 ? lines : lines.map(line => fill(line, { ROUND: twoDigits(count + 1) }));
}

function typingTrack(length, random) {
  const track = [[0, 1]], correction = 4 + Math.floor(random() * Math.max(1, length - 4));
  let at = 0;
  const type = chars => { at += 30 + Math.floor(random() * 151); track.push([at, chars]); };
  for (let chars = 2; chars <= length; chars++) {
    type(chars);
    if (chars === correction && chars < length) { type(chars - 1); type(chars); }
  }
  return track;
}

export function readArgos(storage, reset) {
  let saved;
  try {
    if (reset) storage?.removeItem(key);
    else saved = JSON.parse(storage?.getItem(key));
  } catch {}
  const data = saved?.version === version ? saved : {};
  const chapters = valid(data.chapters, chapterNumbers);
  chapters.add(1);
  const reading = data.reading, scanned = valid(data.scanned, places);
  const loops = nonnegative(data.loops) ? data.loops : 0;
  const heard = valid(data.heard, broadcasts);
  const nameCalls = nonnegative(data.nameCalls) ? data.nameCalls : 0;
  const awaitingEuljiro = data.awaitingEuljiro ?? (loops >= 1 && scanned.has(sillim));
  return {
    visited: valid(data.visited, places), scanned, empty: valid(data.empty, districts),
    chapters, heard, loops,
    washingtonPending: heard.has(washington) && data.washingtonPending === true,
    early: data.early === true,
    awaitingEuljiro: awaitingEuljiro === true && returnChapters.some(number => !chapters.has(number)),
    pendingReturn: nonnegative(data.pendingReturn) ? data.pendingReturn : 0,
    nameCalls,
    repliesDue: nonnegative(data.repliesDue) && data.repliesDue <= Math.min(nameCalls, broadcasts.size) ? data.repliesDue : 0,
    reconPending: data.reconPending === true && reconChapters.some(number => !chapters.has(number)),
    reading: chapters.has(reading?.chapter) && nonnegative(reading.offset) ? { chapter: reading.chapter, offset: reading.offset } : { chapter: 1, offset: 0 },
  };
}

export function createArgos({ storage, reset, random = Math.random, view, reboot = () => {}, euljiroReady = () => {}, routePrinted = () => {} }) {
  const state = readArgos(storage, reset);
  const serialize = () => JSON.stringify({ version, ...state }, (_, value) => value instanceof Set ? [...value] : value);
  const persist = () => {
    if (storage?.mark) storage.mark(key, serialize);
    else try { storage?.setItem(key, serialize()); } catch {}
  };
  const logs = [], memories = [], fieldLines = new Map(), fieldTimes = new Map(), hostileLogs = [];
  const global = [], combatQueue = [], waterSeen = new Set(), here = new Set();
  let now = 0, newsStart = 0, nextNews = 0, lastGlobal = -Infinity, lastCombat = -Infinity, engaged = false;
  let activeLog, activeRadio, interrupt, pendingReboot = false, lastSillim = -1, distance = 0, lastMemory = -1;
  let boot, bootAt = Infinity, silenced = false;
  let insideRecon = false, reconQueued = false;
  let euljiroLog, euljiroRound = -1, waitingRoutes = [];
  let hostileBatch, talkedAt;
  const talk = talkTrack(view, () => argosCopy().signal);
  const canFinish = () => state.scanned.has(euljiro) && state.scanned.has(hongdae);

  function addChapter(number, announce = true) {
    if (state.chapters.has(number)) return false;
    state.chapters.add(number);
    if (announce) fieldLog(unlockLine(number));
    view.unlock?.(number);
    return true;
  }
  function fieldLog(line, combat = false) {
    // 실제 거리와 피격 횟수가 다른 문구를 전투가 끝날 때까지 쌓아 두지 않는다.
    for (const [text, at] of fieldTimes) if (now - at >= 5000) fieldTimes.delete(text);
    if (!fieldLines.has(line) && now - (fieldTimes.get(line) ?? -Infinity) >= 5000) fieldLines.set(line, { lines: [line], combat });
  }
  function flushHostiles() {
    if (!hostileBatch) return;
    const { count, names } = hostileBatch;
    if (count > 4) names[3] = '+' + (count - 3);
    hostileLogs.push({ lines: [argosLine('hostile', { COUNT: count > 1 ? ' x' + count : '', NAMES: names.join(', ') })], combat: true });
    hostileBatch = undefined;
  }
  function hostileUnit(country, name) {
    if (!country || !name) return;
    if (hostileBatch && now >= hostileBatch.until && !activeLog?.place && !logs.some(item => item.place)) flushHostiles();
    hostileBatch ??= { count: 0, names: [], until: now + 4000 };
    hostileBatch.count++;
    const { countries, units } = argosCopy();
    if (hostileBatch.names.length < 4) hostileBatch.names.push(`${countries[country] ?? country} / ${units[name] ?? name}`);
  }
  function queueRadio(item) {
    if (item && activeRadio?.id !== item.id && !state.heard.has(item.id) && !global.some(queued => queued.id === item.id)) global.push(item);
  }
  function block(lines, node, done) {
    logs.push({ lines, duration: node?.scanDurationMs ?? 0, place: true, aloft: true, done });
    queueRadio(linked.get(node?.radio));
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
    if (state.empty.size >= 1) queueRadio(stages[0]);
    if (state.scanned.size >= 3) queueRadio(stages[1]);
    if (state.loops >= 2) queueRadio(stages[2]);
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
    const { recon } = argosCopy(), N = missing.length;
    const lines = [recon.header, fill(recon.gap, { N }), fill(recon.action, { N })];
    for (const [i, number] of missing.entries()) {
      const node = number === 5 ? places.get(park) : targets.shift();
      lines.push(fill(recon.report, { NO: twoDigits(i + 1), PLACE: placeName(node.name) }));
      lines.push(fill(recon.recovered, { NO: twoDigits(number) }));
    }
    lines.push(recon.verdict);
    reconQueued = state.reconPending = true;
    persist();
    block(lines, undefined, () => {
      for (const number of missing) addChapter(number, false);
      reconQueued = state.reconPending = false;
      review();
      persist();
    });
  }
  function enterEuljiro(node, count) {
    here.add(euljiro);
    euljiroRound = count;
    const entry = { routes: waitingRoutes, finished: false };
    euljiroLog = entry;
    waitingRoutes = [];
    const lines = count ? reentryLines(count) : argosCopy().places[euljiro];
    // 채팅이 섞인 묶음은 AI가 한 일까지 통째로 말풍선에서 읽는다. 글자가 깨지는 세 번째 진입부터는 왼쪽 로그에 찍는다.
    logs.push({
      lines, duration: node.scanDurationMs, place: true, aloft: lines.some(line => typeof line !== 'string'), irregular: count === 2, cursor: count >= 3,
      done() {
        entry.finished = true;
        const lines = [];
        if (count && state.awaitingEuljiro) {
          state.awaitingEuljiro = false;
          for (const number of returnChapters) if (addChapter(number, false)) lines.push(unlockLine(number));
        }
        if (count) persist();
        lines.push(...entry.routes);
        if (lines.length) logs.unshift({ lines });
        if (entry === euljiroLog && here.has(euljiro)) euljiroReady();
      },
    });
    if (!count) queueRadio(linked.get(node.radio));
  }
  function routeSelected({ stops, km, token }) {
    if (!Array.isArray(stops) || !stops.length || !stops.every(name => typeof name === 'string' && name.trim()) || !Number.isFinite(km) || km < 0) return;
    const line = argosLine('route', { STOPS: stops.map(placeName).join(' → '), KM: km.toFixed(1) });
    if (Number.isSafeInteger(token)) logs.push({ lines: [line], done: () => routePrinted(token) });
    else if (euljiroLog?.finished) logs.push({ lines: [line] });
    else (euljiroLog?.routes ?? waitingRoutes).push(line);
  }
  function place({ id, phase }) {
    const node = places.get(id);
    if (!node) return;
    if (phase === 'leave') { here.delete(id); return; }
    if (phase !== 'enter' && phase !== 'scanned') return;
    if (id === sillim) {
      if (phase !== 'scanned') return;
      if (!canFinish()) {
        if (!state.early) { state.early = true; block(argosCopy().early, { radio: earlyRadio }); persist(); }
        else queueRadio(linked.get(earlyRadio));
        return;
      }
      if (pendingReboot || lastSillim === state.loops) return;
      lastSillim = state.loops;
      pendingReboot = true;
      block(argosCopy().places[id], node, () => {
        pendingReboot = false;
        euljiroLog = undefined;
        state.pendingReturn = lastSillim + 1;
        state.awaitingEuljiro = returnChapters.some(number => !state.chapters.has(number));
        persist();
        reboot(state.pendingReturn);
      });
    } else if (id === euljiro) {
      const count = Math.max(state.loops, state.pendingReturn, Number(state.awaitingEuljiro));
      if ((phase === 'enter' || !count) && (!here.has(id) || euljiroRound !== count)) enterEuljiro(node, count);
      else if (phase === 'enter' || state.scanned.has(id)) return;
    } else if (!here.has(id)) {
      here.add(id);
      block(argosCopy().places[id], node);
    } else if (phase === 'enter' || state.scanned.has(id)) return;
    state.visited.add(id);
    if (phase === 'scanned') state.scanned.add(id);
    review();
    persist();
  }
  function loop(count) {
    if (!nonnegative(count) || count <= state.loops) return;
    state.loops = count;
    if (count >= state.pendingReturn) state.pendingReturn = 0;
    const inEuljiro = euljiroRound === count && here.has(euljiro);
    here.clear();
    if (inEuljiro) here.add(euljiro);
    review();
    persist();
  }
  function district(name) {
    if (!districts.has(name) || state.empty.has(name)) return;
    state.empty.add(name);
    const [low, high] = rules.empty.range;
    const rate = (low + Math.floor(random() * (Math.round((high - low) * 10) + 1)) / 10).toFixed(1);
    block(argosCopy().empty.map(line => fill(line, { DISTRICT: placeName(name), RATE: rate })));
    review();
    persist();
  }
  function water({ kind, name }) {
    if (kind !== 'river' && (kind !== 'bridge' || typeof name !== 'string' || !name.trim())) return;
    const id = kind === 'river' ? 'river' : 'bridge:' + name;
    if (waterSeen.has(id)) return;
    waterSeen.add(id);
    const values = { BRIDGE: placeName(name) };
    block(argosCopy().water[kind].map(line => typeof line === 'string' ? fill(line, values) : line));
    queueRadio({ id, words: kind, priority: 2 });
    if (kind === 'bridge') fieldLog(argosLine('bridge', { NAME: values.BRIDGE }), true);
  }
  function travel(metres) {
    if (!(metres > 0 && Number.isFinite(metres))) return;
    distance += metres;
    if (distance < rules.randomPoolIntervalM) return;
    distance %= rules.randomPoolIntervalM;
    const pool = rules.memories, count = pool.length;
    lastMemory = (lastMemory + 1 + Math.floor(random() * (lastMemory < 0 ? count : count - 1))) % count;
    // 말풍선이 밀려 있으면 새 기억을 쌓지 않는다. 지나간 자리의 기억이 한참 뒤에 나오지 않게 한다.
    if (!memories.length) memories.push(pool[lastMemory]);
  }
  function combatEvent(trigger) {
    const event = combat.get(trigger);
    if (!event || (trigger === 'FIRST_ENGAGEMENT' && engaged)) return;
    if (combatQueue.some(item => item.trigger === trigger)) return;
    if (!event.override && now - lastCombat < rules.combatCooldownMs && trigger !== 'FIRST_ENGAGEMENT') return;
    if (trigger === 'FIRST_ENGAGEMENT') engaged = true;
    const pick = Math.floor(random() * event.signalLost.length);
    combatQueue.push({ trigger, pick, signalLost: event.signalLost[pick], override: event.override });
  }
  function takeLog() {
    if (boot && now >= bootAt) { logs.unshift({ lines: boot, duration: 380 }); boot = undefined; }
    if (logs.length) return logs.shift();
    if (memories.length && !talk.busy) { const memory = memories.shift(); block(argosCopy().memories[memory.id], memory); return logs.shift(); }
    if (hostileBatch && now >= hostileBatch.until) flushHostiles();
    if (hostileLogs.length) return hostileLogs.shift();
    if (!fieldLines.size) return;
    for (const [line, item] of fieldLines) {
      fieldLines.delete(line);
      fieldTimes.set(line, now);
      return item;
    }
  }
  /** 장소·이동 기록은 전차 위 말풍선으로 읽는다. 기다리는 동안 창을 닫아도 기록에는 남는다. */
  function readAloft({ lines }) {
    const { who } = argosCopy(), pages = layPages(lines, who), { log, talks } = layTalk(lines, who);
    if (pages.length) talk.push(pages);
    for (const found of talks) view.record?.('talk', talkRecord(found));
    if (log.length) view.record?.('log', log.join('\n'));
  }
  function stepLog() {
    if (!activeLog) {
      if (boot && now < bootAt) return;
      const item = takeLog();
      if (!item) return;
      const { log: lines } = layTalk(item.lines, argosCopy().who);
      const count = lines.reduce((sum, line) => sum + (line.startsWith('[') ? 0 : 1), 0);
      const each = item.duration ? item.duration / Math.max(1, count) : 575;
      activeLog = { ...item, lines, index: 0, each, at: now, shown: -1 };
      // 말풍선으로 읽는 기록은 왼쪽 로그에 찍지 않고 장소를 훑는 시간만 지킨다. 다음 이동은 이 시간이 끝나면 시작한다.
      if (item.aloft) { readAloft(item); activeLog.until = now + each * count; } else view.logOpen();
    }
    const item = activeLog;
    if (item.aloft && now < item.until) return;
    if (!item.aloft) while (item.index < item.lines.length) {
      const line = item.lines[item.index];
      if (item.shown === -1) view.logLine(item.combat);
      const elapsed = now - item.at;
      let duration = line.startsWith('[') ? 0 : item.each, chars;
      if (item.irregular) {
        if (!item.track) { item.track = typingTrack(line.length, random); item.beat = 0; }
        while (item.beat + 1 < item.track.length && item.track[item.beat + 1][0] <= elapsed) item.beat++;
        duration = item.track.at(-1)[0];
        chars = item.track[item.beat][1];
      } else chars = duration ? Math.min(line.length, 1 + Math.floor(line.length * elapsed / duration)) : line.length;
      if (chars !== item.shown && (item.shown < 0 || chars === line.length || now - item.wrote >= pen)) { item.shown = chars; item.wrote = now; view.logText(chars === line.length ? line : line.slice(0, chars)); }
      if (now < item.at + duration) return;
      item.index++;
      item.at += duration;
      item.shown = -1;
      item.track = undefined;
    }
    if (!item.aloft) {
      view.logClose(item.cursor);
      if (item.lines.length) view.record?.('log', item.lines.join('\n'));
    }
    activeLog = undefined;
    item.done?.();
    if (item.place && hostileBatch && !logs.some(next => next.place)) flushHostiles();
  }
  function takeRadio() {
    while (nextNews < news.length && state.heard.has(news[nextNews].id)) {
      if (news[nextNews].id === washington && state.washingtonPending) break;
      nextNews++;
    }
    if (nextNews < news.length && now - newsStart >= news[nextNews].atSec * 1000) return news[nextNews++];
    if (global.length && now - lastGlobal >= rules.globalBroadcastCooldownMs) {
      let first = -1, priority = Infinity;
      for (let i = 0; i < global.length; i++) {
        const item = global[i], rank = item.priority ?? 4;
        if (item.log && (activeLog || logs.length || boot)) continue;
        if (rank < priority) { first = i; priority = rank; }
      }
      if (first >= 0) return global.splice(first, 1)[0];
    }
    const ready = now - lastCombat >= rules.combatCooldownMs;
    for (let i = 0; i < combatQueue.length; i++) if (ready || combatQueue[i].override) return combatQueue.splice(i, 1)[0];
  }
  function queueReply(call) {
    const { replies } = argosCopy(), index = Math.min(call, replies.length - 1);
    logs.push({ lines: [replies[index]], irregular: index >= 2, done() { state.repliesDue--; persist(); } });
  }
  function resumeReplies() {
    for (let call = state.nameCalls - state.repliesDue; call < state.nameCalls; call++) queueReply(call);
  }
  function replyToName(item) {
    if (item.nameReplied || !item.callsArgos) return false;
    item.nameReplied = true;
    queueReply(state.nameCalls);
    state.repliesDue++;
    if (state.nameCalls < Number.MAX_SAFE_INTEGER) state.nameCalls++;
    return true;
  }
  function stepRadio() {
    if (interrupt && now >= interrupt.at) { logs.push({ lines: interrupt.lines }); interrupt = undefined; }
    if (!activeRadio) {
      const item = takeRadio();
      if (!item) return;
      if (item.trigger) lastCombat = now;
      else lastGlobal = now;
      const copy = argosCopy(), words = item.trigger ? undefined : copy.radio[item.words ?? item.id];
      const [channel, text] = words ? [words.channel, words.text] : copy.combat[item.trigger][item.pick];
      const letter = 19 * letterPace(), typing = text.length * letter, holding = Math.max(1600, text.length * 22 * letterPace());
      const noise = item.signalLost ? rules.signalLostNoiseMs : 0, glitch = item.glitchMs ?? 0;
      activeRadio = { ...item, channel, text, letter, typing, glitch, corrupted: words?.glitch, interrupt: words?.interrupt, noise,
        end: typing + glitch + (noise || holding), at: now, shown: -1 };
      // 워싱턴은 화면이 돌아온 순간에 이미 답한다. 방송을 끝내기 전 닫았다면 방송만 다시 들려준다.
      if (item.id === washington && state.washingtonPending) activeRadio.nameReplied = true;
      if (item.log) logs.push({ lines: [words.log] });
      view.radioOpen(channel);
    }
    const item = activeRadio, elapsed = now - item.at;
    if (elapsed >= item.end) {
      const saveBroadcast = broadcasts.has(item.id);
      if (saveBroadcast) state.heard.add(item.id);
      if (item.id === washington) state.washingtonPending = false;
      if (replyToName(item) || saveBroadcast) persist();
      if (item.interruptMs) interrupt = { at: now + item.interruptMs, lines: item.interrupt };
      activeRadio = undefined;
      view.record?.('radio', item.channel + '\n' + item.text);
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
      if (item.id === washington && !item.nameReplied && replyToName(item)) {
        state.heard.add(item.id);
        state.washingtonPending = true;
        persist();
      }
    }
    if (item.noise && typed >= item.typing) {
      if (!silenced) { silenced = true; view.radioText(item.text, 'noise'); }
      return;
    }
    silenced = false;
    const chars = Math.min(item.text.length, 1 + Math.floor(typed / item.letter));
    if (chars !== item.shown && (item.shown < 0 || chars === item.text.length || now - item.wrote >= pen)) { item.shown = chars; item.wrote = now; view.radioText(item.text.slice(0, chars), ''); }
  }

  return {
    state, canFinish, place, approachSillim, loop, district, water, travel, routeSelected, combat: combatEvent, fieldLog, hostileUnit,
    deploy(lines, fresh) {
      here.clear();
      activeLog = euljiroLog = undefined; waitingRoutes = [];
      logs.length = memories.length = 0;
      talk.clear();
      pendingReboot = reconQueued = insideRecon = false; lastSillim = -1;
      waterSeen.clear();
      if (fresh) {
        state.visited.clear(); state.scanned.clear(); state.empty.clear(); state.early = false;
        state.heard.clear(); state.washingtonPending = false; state.repliesDue = 0;
        if (activeRadio) view.radioClose();
        activeRadio = interrupt = undefined;
        global.length = combatQueue.length = 0;
        silenced = engaged = false;
        newsStart = now; nextNews = 0; lastGlobal = lastCombat = -Infinity;
        state.pendingReturn = 0; state.reconPending = false;
        hostileBatch = undefined; hostileLogs.length = 0; fieldLines.clear();
        review();
      }
      logs.push({ lines });
      resumeReplies();
      persist();
    },
    start(lines) { boot = lines; bootAt = 1000; review(); resumeReplies(); persist(); },
    read(chapter, offset) {
      if (state.chapters.has(chapter) && nonnegative(offset) && (chapter !== state.reading.chapter || offset !== state.reading.offset)) {
        state.reading = { chapter, offset };
        persist();
      }
    },
    /** reading 이면 화면을 덮은 글을 읽는 중이라 말풍선은 그 줄에서 기다린다. */
    step(time, reading = false) {
      now = time; stepRadio(); stepLog();
      talk.step(reading || talkedAt === undefined ? 0 : time - talkedAt);
      talkedAt = time;
    },
    hush: talk.clear,
  };
}
