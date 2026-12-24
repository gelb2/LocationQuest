import rules from './rules.json' with { type: 'json' };
import { epsg5186 } from '../../mapped/tile-index.js';
import { argosCopy, argosLine, argosMemories } from '../copy/argos.js';
import { isMemoryId } from '../copy/talks.js';
import { fill, language, letterPace, placeName } from '../copy/index.js';
import { isTickerId, landsKept, maskOf, recentKept, remember, tickerPlan } from '../copy/ticker.js';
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
const memoryIds = { has: isMemoryId };
const { news, stages } = rules;
const linked = new Map(rules.linked.map(item => [item.id, item]));
const [stage1, stage2, stage3] = stages.map(item => item.id);
// 작전마다 한 번, 조건을 넘는 순간에만 나오는 단계 방송.
const milestones = stages.filter(item => item.perOperation);
const washington = 'NEWS_INTRO_WASHINGTON';
const combat = new Map(rules.combat.map(item => [item.trigger, item]));
const broadcasts = new Set([...linked.keys(), ...news.map(item => item.id), ...stages.map(item => item.id)]);
// 들은 기록에는 방송한 상황과, 한 번만 나오게 정한 무전의 번호가 남는다.
const heardIds = { has: value => broadcasts.has(value) || isTickerId(value) };
// 묶음에 다른 문구가 있으면 장소·단계 방송은 다음 회차와 다음 전투에, 시작 뉴스는 다음 전투에 다시 나온다.
const returning = [...linked.keys(), ...stages.filter(item => !item.perOperation).map(item => item.id)];
const opening = news.map(item => item.id);
const key = 'lq:argos', version = 1;
// 주행거리는 이만큼 갈 때마다 저장에 올린다.
const savedMetres = 100;
// 이 시간 안에 이만큼 격파하거나 맞으면 한 번 울리고 처음부터 다시 센다.
const wipe = { kills: 4, ms: 15000 }, ricochet = { hits: 8, ms: 10000 };

const valid = (values, allowed) => new Set(Array.isArray(values) ? values.filter(value => allowed.has(value)) : []);
const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const chapterNumbers = new Set(Array.from({ length: 11 }, (_, i) => i + 1));
const returnChapters = [9, 10, 11];
// 글자를 다시 적을 때마다 겹친 층을 새로 칠한다. 두 장면에 한 번만 적는다.
const pen = 30;
// 글자를 다 찍은 방송이 머무는 가장 짧은 시간.
const shortestHold = 1600;
const reconChapters = [5, 6, 7], earlyRadio = 'RADIO_SILLIM_EARLY';
const twoDigits = number => String(number).padStart(2, '0');
const unlockLine = number => argosLine('unlocked', { NO: number === 11 ? argosCopy().lines.epilogue : twoDigits(number) });
// 전투와 주행에서 일어난 일이 아닌 기록은 왼쪽 로그 대신 말풍선 한 장에 담는다.
// 차례를 기다리는 글은 적는 함수로 둔다. 띄우는 순간의 언어로 적는다.
const read = text => typeof text === 'function' ? text() : text;
/** 같은 언어에서는 처음 고른 글을 지킨다. 운영 화면에서 문구를 여럿 둔 자리는 부를 때마다 다른 글을 골라, 말풍선과 기록이 어긋난다. */
function later(write) {
  if (typeof write !== 'function') return write;
  let tongue, text;
  return () => {
    if (tongue !== language()) { tongue = language(); text = write(); }
    return text;
  };
}
const aside = (lines, more) => ({ lines: later(lines), aloft: true, whole: true, ...more });
const chatted = lines => lines.some(line => typeof line !== 'string');
function reentryLines(count) {
  const lines = argosCopy().visits[Math.min(3, count) - 1];
  return count < 3 ? lines : lines.map(line => fill(line, { ROUND: twoDigits(count + 1) }));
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
  const heard = valid(data.heard, heardIds);
  const nameCalls = nonnegative(data.nameCalls) ? data.nameCalls : 0;
  // 상황마다 이 기기에서 나온 문구를 새것부터 적는다. 새 작전으로 들은 기록을 비워도 남는다.
  const said = {};
  for (const slot of broadcasts) {
    const saved = data.said?.[slot];
    const kept = Array.isArray(saved) ? saved.filter(id => heardIds.has(id)) : [];
    // 이 칸이 없던 때의 기록에서 들은 방송은 원문을 들은 것이다.
    if (!kept.length && heard.has(slot)) kept.push(slot);
    said[slot] = Array.from({ length: recentKept }, (_, i) => kept[i] ?? null);
  }
  const awaitingEuljiro = data.awaitingEuljiro ?? (loops >= 1 && scanned.has(sillim));
  return {
    visited: valid(data.visited, places), scanned, empty: valid(data.empty, districts),
    // 이번 바퀴에 말풍선으로 연 이동 중의 기억. 연 차례대로 남고, 이 칸이 없던 때의 기록은 빈 것으로 읽는다.
    recalled: [...valid(data.recalled, memoryIds)],
    chapters, heard, loops, said,
    // 진행률 뉴스의 분모와 분자. 분모는 고른 길 전체(이미 달린 거리 + 남은 거리), 분자는 이 바퀴에서 달린 거리다.
    // 0 은 경로를 모르는 상태다. 이 칸이 없던 때의 기록도 0 이다.
    routeTotalM: Number.isFinite(data.routeTotalM) && data.routeTotalM >= 0 ? data.routeTotalM : 0,
    routeTravelledM: Number.isFinite(data.routeTravelledM) && data.routeTravelledM >= 0 ? data.routeTravelledM : 0,
    // 다음에 낼 진행률 뉴스의 순번. 이어하기에서 지난 지점의 뉴스를 다시 쏟지 않게 남긴다.
    nextProgressNews: nonnegative(data.nextProgressNews) ? data.nextProgressNews : 0,
    // 한 작전의 누적. 이 칸이 없던 때의 기록은 0 에서 센다.
    driven: Number.isFinite(data.driven) && data.driven >= 0 ? data.driven : 0,
    kills: nonnegative(data.kills) ? data.kills : 0,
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
  let now = 0, newsStart = 0, nextNews = 0, lastGlobal = -Infinity, lastCombat = -Infinity, lastOrdinary = -Infinity, engaged = false;
  let activeLog, activeRadio, interrupt, pendingReboot = false, lastSillim = -1, distance = 0, lastMemory;
  let boot, bootAt = Infinity, silenced = false;
  let insideRecon = false, reconQueued = false;
  let euljiroLog, euljiroRound = -1, waitingRoutes = [];
  let hostileBatch, talkedAt;
  const talk = talkTrack(view, () => argosCopy().signal, random);
  const ticker = tickerPlan();
  ticker.prime();
  // 최근 전투 무전의 나라. 상황을 가리지 않고 하나다.
  const recentLands = new Array(landsKept).fill(0);
  const fallen = new Float64Array(wipe.kills), fallenLands = new Array(wipe.kills).fill(undefined), struckAt = new Float64Array(ricochet.hits);
  let falls = 0, hits = 0, savedAt = state.driven;
  const reached = stage => (stage.visited !== undefined && state.visited.size >= stage.visited)
    || (stage.drivenM !== undefined && state.driven >= stage.drivenM)
    || (stage.kills !== undefined && state.kills >= stage.kills)
    || (stage.loops !== undefined && state.loops >= stage.loops);
  /** 이미 넘긴 조건의 방송은 다시 내지 않는다. */
  function settle() {
    for (const stage of milestones) if (reached(stage)) state.heard.add(stage.id);
  }
  settle();
  lastMemory = state.recalled.at(-1);
  /** 아직 열지 않은 기억에서 하나를 고른다. 모두 열었으면 처음부터 돌고, 바로 앞의 것은 잇따라 내지 않는다. */
  function nextMemory() {
    const pool = argosMemories();
    if (pool.length && pool.every(item => state.recalled.includes(item.id))) state.recalled.length = 0;
    let left = 0;
    for (let i = 0; i < pool.length; i++) if (!state.recalled.includes(pool[i].id) && pool[i].id !== lastMemory) left++;
    let turn = Math.floor(random() * left);
    for (let i = 0; i < pool.length; i++) if (!state.recalled.includes(pool[i].id) && pool[i].id !== lastMemory && !turn--) return pool[i];
  }
  const canFinish = () => state.scanned.has(euljiro) && state.scanned.has(hongdae);

  function addChapter(number, announce = true) {
    if (state.chapters.has(number)) return false;
    state.chapters.add(number);
    if (announce) {
      // 함께 열린 장은 한 말풍선에 적는다.
      const last = logs.at(-1);
      if (last?.unlock) last.unlock.push(number);
      else { const unlock = [number]; logs.push(aside(() => unlock.map(unlockLine), { unlock })); }
    }
    view.unlock?.(number);
    return true;
  }
  function fieldLog(write, combat = false) {
    write = later(write);
    const line = read(write);
    if (!line) return;
    // 실제 거리와 피격 횟수가 다른 문구를 전투가 끝날 때까지 쌓아 두지 않는다.
    for (const [text, at] of fieldTimes) if (now - at >= 5000) fieldTimes.delete(text);
    if (!fieldLines.has(line) && now - (fieldTimes.get(line) ?? -Infinity) >= 5000) fieldLines.set(line, { lines: () => [read(write)], combat });
  }
  function flushHostiles() {
    if (!hostileBatch) return;
    const { count, met } = hostileBatch;
    const line = later(() => {
      const { countries, units } = argosCopy(), names = met.map(([country, name]) => `${countries[country] ?? country} / ${units[name] ?? name}`);
      if (count > 4) names[3] = '+' + (count - 3);
      return argosLine('hostile', { COUNT: count > 1 ? ' x' + count : '', NAMES: names.join(', ') });
    });
    if (line()) hostileLogs.push({ lines: () => [line()], combat: true });
    hostileBatch = undefined;
  }
  function hostileUnit(country, name) {
    if (!country || !name) return;
    if (hostileBatch && now >= hostileBatch.until && !activeLog?.place && !logs.some(item => item.place)) flushHostiles();
    hostileBatch ??= { count: 0, met: [], until: now + 4000 };
    hostileBatch.count++;
    if (hostileBatch.met.length < 4) hostileBatch.met.push([country, name]);
  }
  /** 타격 발동 알림. 읽던 말풍선을 멈추고 끼어든다. */
  function notice(write) { const line = later(write); readAloft(aside(() => [read(line) ?? ''], { urgent: true })); }
  /** 타격에 딸린 무전. 급한 전투 무전과 같은 차례를 쓰고, 기다리던 앞 무전은 새것으로 바꾼다. */
  function strikeRadio(lines, values, ...countries) {
    for (let i = combatQueue.length - 1; i >= 0; i--) if (combatQueue[i].words) combatQueue.splice(i, 1);
    const words = i => () => {
      const said = read(lines)[i], known = read(values);
      return said ? { channel: fill(said[0], known), text: fill(said[1], known) } : null;
    };
    for (let i = read(lines).length - 1; i >= 0; i--) combatQueue.unshift({ trigger: 'BREACH', override: true, said: 'BREACH', mask: maskOf(countries), words: words(i) });
  }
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
    if (activeRadio || (item.gap !== undefined && now - lastGlobal < item.gap)) return false;
    air(item);
    return true;
  };
  function block(write, node, done, radio = tieRadio(node?.radio)) {
    const lines = later(write);
    logs.push({ lines, duration: node?.scanDurationMs ?? 0, place: true, aloft: true, recall: Boolean(node?.id) || chatted(read(lines)), done, radio });
  }
  function release(slots) {
    for (let i = 0; i < slots.length; i++) {
      // 화면이 깨진 뒤에 닫은 워싱턴은 원문을 마저 들려줄 때까지 들은 기록에 둔다.
      if (slots[i] === washington && state.washingtonPending) continue;
      if (ticker.bundled(slots[i]) > 1) state.heard.delete(slots[i]);
    }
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
    if (state.empty.size >= 1) queueRadio(stage1);
    if (state.scanned.size >= 3) queueRadio(stage2);
    if (state.loops >= 2) queueRadio(stage3);
    for (const stage of milestones) if (reached(stage)) queueRadio(stage.id);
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
    const lines = later(() => count ? reentryLines(count) : argosCopy().places[euljiro]);
    // 글자가 깨지는 세 번째 진입부터는 한 장에 담고, 지난 대화를 다시 받는다는 표시를 붙이지 않는다.
    logs.push({
      radio: tieRadio(node.radio), lines, duration: node.scanDurationMs, place: true, aloft: true, recall: count < 2, whole: count >= 2, irregular: count === 2, cursor: count >= 3,
      done() {
        entry.finished = true;
        const unlocked = [];
        if (count && state.awaitingEuljiro) {
          state.awaitingEuljiro = false;
          for (const number of returnChapters) if (addChapter(number, false)) unlocked.push(number);
        }
        if (count) persist();
        if (entry.routes.length) { const routes = [...entry.routes]; logs.unshift({ lines: () => routes.map(read) }); }
        if (unlocked.length) logs.unshift(aside(() => unlocked.map(unlockLine)));
        if (entry === euljiroLog && here.has(euljiro)) euljiroReady();
      },
    });
  }
  function routeSelected({ stops, km, token }) {
    if (!Array.isArray(stops) || !stops.length || !stops.every(name => typeof name === 'string' && name.trim()) || !Number.isFinite(km) || km < 0) return;
    const names = [...stops], line = later(() => argosLine('route', { STOPS: names.map(placeName).join(' → '), KM: km.toFixed(1) }));
    if (Number.isSafeInteger(token)) logs.push({ lines: () => [line()], done: () => routePrinted(token) });
    else if (euljiroLog?.finished) logs.push({ lines: () => [line()] });
    else (euljiroLog?.routes ?? waitingRoutes).push(line);
    // 토큰이 붙는 것은 을지로3가에서 새로 고른 다음 바퀴의 길이다. 그 밖에는 가던 길을 바꾸거나 다시 알린 것이라 달린 거리를 둔다.
    if (Number.isSafeInteger(token)) { state.routeTravelledM = 0; state.nextProgressNews = 0; }
    measureRoute(km * 1000);
    persist();
  }
  /** 남은 거리를 받으면 달린 거리에 더해 길 전체로 적는다. 같은 길을 다시 알려도 진행률은 그대로다. */
  function measureRoute(remaining) {
    state.routeTotalM = state.routeTravelledM + remaining;
  }
  function place({ id, phase }) {
    const node = places.get(id);
    if (!node) return;
    if (phase === 'leave') { here.delete(id); return; }
    if (phase !== 'enter' && phase !== 'scanned') return;
    if (id === sillim) {
      if (phase !== 'scanned') return;
      if (!canFinish()) {
        // 조기 접근의 기록과 무전은 원문대로 함께 한 번만 나온다.
        if (!state.early) { state.early = true; block(() => argosCopy().early, { radio: earlyRadio }); persist(); }
        return;
      }
      if (pendingReboot || lastSillim === state.loops) return;
      lastSillim = state.loops;
      pendingReboot = true;
      block(() => argosCopy().places[id], node, () => {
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
      block(() => argosCopy().places[id], node);
    } else if (phase === 'enter' || state.scanned.has(id)) return;
    state.visited.add(id);
    if (phase === 'scanned') state.scanned.add(id);
    review();
    persist();
  }
  function loop(count) {
    if (!nonnegative(count) || count <= state.loops) return;
    const before = state.loops;
    state.loops = count;
    state.routeTravelledM = 0; state.nextProgressNews = 0;
    if (count >= state.pendingReturn) state.pendingReturn = 0;
    release(returning);
    passed('loops', before);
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
    block(() => argosCopy().empty.map(line => fill(line, { DISTRICT: placeName(name), RATE: rate })));
    review();
    persist();
  }
  function water({ kind, name }) {
    if (kind !== 'river' && (kind !== 'bridge' || typeof name !== 'string' || !name.trim())) return;
    const id = kind === 'river' ? 'river' : 'bridge:' + name;
    if (waterSeen.has(id)) return;
    waterSeen.add(id);
    const said = ticker.pick(kind, ticker.pools.get(kind).list.length > 1 ? random() : 0, state.heard);
    block(() => argosCopy().water[kind].map(line => typeof line === 'string' ? fill(line, { BRIDGE: placeName(name) }) : line), undefined, undefined,
      said && ticker.playable(said, state.heard) ? { ...said, id, said: said.id } : undefined);
    if (kind === 'bridge') fieldLog(() => argosLine('bridge', { NAME: placeName(name) }), true);
  }
  /** 누적이 조건을 막 넘었으면 단계 방송을 올린다. */
  function passed(name, before) {
    for (const stage of milestones) if (stage[name] !== undefined && before < stage[name] && reached(stage)) { queueRadio(stage.id); persist(); }
  }
  function travel(metres) {
    if (!(metres > 0 && Number.isFinite(metres))) return;
    const before = state.driven;
    state.driven += metres;
    state.routeTravelledM += metres;
    if (state.driven - savedAt >= savedMetres) { savedAt = state.driven; persist(); }
    passed('drivenM', before);
    distance += metres;
    if (distance < rules.randomPoolIntervalM) return;
    distance %= rules.randomPoolIntervalM;
    // 말풍선이 밀려 있으면 새 기억을 쌓지 않는다. 지나간 자리의 기억이 한참 뒤에 나오지 않게 한다.
    if (memories.length) return;
    const memory = nextMemory();
    if (memory) memories.push(memory);
  }
  function combatEvent(trigger, land) {
    const event = combat.get(trigger);
    if (!event || (trigger === 'FIRST_ENGAGEMENT' && engaged)) return;
    // 같은 상황은 하나만 기다린다. 일반 무전은 상황을 가리지 않고 하나만 기다린다.
    for (let i = 0; i < combatQueue.length; i++) if (combatQueue[i].trigger === trigger || (!event.override && !combatQueue[i].override)) return;
    // 간격은 일반 무전끼리 잰다. 급한 무전이 이어져도 일반 무전이 나온다.
    if (!event.override && now - lastOrdinary < rules.combatCooldownMs && trigger !== 'FIRST_ENGAGEMENT') return;
    let shun = 0;
    for (let i = 0; i < landsKept; i++) shun |= recentLands[i];
    const said = ticker.pick(trigger, random(), state.heard, land, shun);
    if (!said) return;
    if (trigger === 'FIRST_ENGAGEMENT') engaged = true;
    combatQueue.push(said);
  }
  /** 적 한 기를 격파했다. 짧은 사이에 몰린 격파는 그 가운데 가장 많은 나라의 무전을 부른다. */
  function killed(land) {
    const before = state.kills;
    if (state.kills < Number.MAX_SAFE_INTEGER) state.kills++;
    persist();
    passed('kills', before);
    fallen[falls % wipe.kills] = now;
    fallenLands[falls % wipe.kills] = land;
    falls++;
    if (falls < wipe.kills || now - fallen[falls % wipe.kills] > wipe.ms) return;
    let most, best = 0;
    for (let i = 0; i < wipe.kills; i++) {
      let same = 0;
      for (let j = 0; j < wipe.kills; j++) if (fallenLands[j] === fallenLands[i]) same++;
      if (same > best) { best = same; most = fallenLands[i]; }
    }
    falls = 0;
    combatEvent('SQUAD_WIPE', most);
  }
  /** 적 포탄이나 미사일에 맞았다. */
  function struck(land) {
    struckAt[hits % ricochet.hits] = now;
    hits++;
    if (hits < ricochet.hits || now - struckAt[hits % ricochet.hits] > ricochet.ms) return;
    hits = 0;
    combatEvent('RICOCHET_SATURATION', land);
  }
  /** 바로 끼어들 수 있는 급한 무전의 자리. 없으면 -1. */
  function urgentAt() {
    for (let i = 0; i < combatQueue.length; i++) {
      const item = combatQueue[i];
      if (item.override && now - lastCombat >= (item.gap ?? 0)) return i;
    }
    return -1;
  }
  function takeLog() {
    if (boot && now >= bootAt) { logs.unshift(aside(boot)); boot = undefined; }
    if (logs.length) return logs.shift();
    if (memories.length && !talk.busy) { const memory = memories.shift(); state.recalled.push(lastMemory = memory.id); persist(); block(() => argosCopy().memories[memory.id], memory); return logs.shift(); }
    if (hostileBatch && now >= hostileBatch.until) flushHostiles();
    if (hostileLogs.length) return hostileLogs.shift();
    if (!fieldLines.size) return;
    for (const [line, item] of fieldLines) {
      fieldLines.delete(line);
      fieldTimes.set(line, now);
      return item;
    }
  }
  /** 말풍선으로 옮긴 기록도 기록 화면에는 남는다. 읽은 뒤의 일이 있는 벌은 다 읽었을 때 남긴다. */
  function readAloft(item) {
    const keep = () => {
      const { log, talks } = layTalk(read(item.lines), argosCopy().who);
      for (const found of talks) view.record?.('talk', talkRecord(found));
      if (log.length) view.record?.('log', log.join('\n'));
    };
    if (!item.read) keep();
    talk.push(() => layPages(read(item.lines), argosCopy().who, item), { recall: item.recall, urgent: item.urgent, read: item.read && (() => { keep(); item.read(); }), cue: item.radio && cue(item.radio) });
  }
  function stepLog() {
    if (!activeLog) {
      if (boot && now < bootAt) return;
      const item = takeLog();
      if (!item) return;
      const { log: lines } = layTalk(read(item.lines), argosCopy().who);
      const count = lines.reduce((sum, line) => sum + (line.startsWith('[') ? 0 : 1), 0);
      const each = item.duration ? item.duration / Math.max(1, count) : 575;
      activeLog = { ...item, lines, index: 0, each, at: now, shown: -1 };
      // 말풍선으로 읽는 기록은 장소를 훑는 시간만 지킨다. 다음 이동은 이 시간이 끝나면 시작한다. 장소가 아닌 기록은 기다리지 않는다.
      if (item.aloft) { readAloft(item); activeLog.until = item.whole && !item.place ? now : now + (item.duration || each * count); } else view.logOpen();
    }
    const item = activeLog;
    if (item.aloft && now < item.until) return;
    if (!item.aloft) while (item.index < item.lines.length) {
      const line = item.lines[item.index];
      if (item.shown === -1) view.logLine(item.combat);
      const elapsed = now - item.at, duration = line.startsWith('[') ? 0 : item.each;
      const chars = duration ? Math.min(line.length, 1 + Math.floor(line.length * elapsed / duration)) : line.length;
      if (chars !== item.shown && (item.shown < 0 || chars === line.length || now - item.wrote >= pen)) { item.shown = chars; item.wrote = now; view.logText(chars === line.length ? line : line.slice(0, chars)); }
      if (now < item.at + duration) return;
      item.index++;
      item.at += duration;
      item.shown = -1;
    }
    if (!item.aloft) {
      view.logClose();
      if (item.lines.length) view.record?.('log', item.lines.join('\n'));
    }
    activeLog = undefined;
    item.done?.();
    if (item.place && hostileBatch && !logs.some(next => next.place)) flushHostiles();
  }
  /** 이 작전에서 아직 내지 않은 뉴스다. */
  function awaits(item) {
    return item.slot ? !state.heard.has(item.slot) && ticker.bundled(item.slot) > 0 : ticker.playable(item, state.heard);
  }
  function takeRadio() {
    const urgent = urgentAt();
    if (urgent >= 0) return combatQueue.splice(urgent, 1)[0];
    const { timeline, progressTimeline } = ticker;
    while (nextNews < timeline.length) {
      const item = timeline[nextNews];
      if (item.id === washington && state.washingtonPending && !item.off) break;
      if (awaits(item)) break;
      nextNews++;
    }
    if (nextNews < timeline.length && now - newsStart >= timeline[nextNews].atSec * 1000) {
      const item = timeline[nextNews++];
      // 워싱턴은 화면이 깨진 뒤에 닫았으면 원문을 다시 들려준다.
      if (!item.slot || (item.id === washington && state.washingtonPending)) return item;
      return ticker.choose(item.slot, random, state.said[item.slot]);
    }
    while (state.nextProgressNews < progressTimeline.length && !awaits(progressTimeline[state.nextProgressNews])) state.nextProgressNews++;
    if (state.nextProgressNews < progressTimeline.length) {
      const item = progressTimeline[state.nextProgressNews];
      const due = state.routeTotalM > 0 ? state.routeTravelledM / state.routeTotalM >= item.atProgress
        : item.atSec !== undefined && now - newsStart >= item.atSec * 1000;
      // 빠르게 여러 지점을 지나도 방송 사이의 간격을 두고 하나씩 낸다.
      if (due && now - lastGlobal >= (item.gap ?? rules.globalBroadcastCooldownMs)) {
        state.nextProgressNews++;
        return item.slot ? ticker.choose(item.slot, random, state.said[item.slot]) : item;
      }
    }
    if (global.length) {
      let first = -1, priority = Infinity;
      for (let i = 0; i < global.length; i++) {
        const item = global[i], rank = item.priority ?? 4;
        if (now - lastGlobal < (item.gap ?? rules.globalBroadcastCooldownMs)) continue;
        if (rank < priority) { first = i; priority = rank; }
      }
      if (first >= 0) return global.splice(first, 1)[0];
    }
    let first = -1, priority = Infinity;
    for (let i = 0; i < combatQueue.length; i++) {
      const item = combatQueue[i], rank = item.priority ?? 4;
      if (now - (item.override ? lastCombat : lastOrdinary) < (item.gap ?? (item.override ? 0 : rules.combatCooldownMs))) continue;
      if (rank < priority) { first = i; priority = rank; }
    }
    if (first >= 0) return combatQueue.splice(first, 1)[0];
  }
  function reply(call) {
    const index = Math.min(call, argosCopy().replies.length - 1);
    return aside(() => [argosCopy().replies[index] ?? ''], { urgent: true, irregular: index >= 2, read() { state.repliesDue--; persist(); } });
  }
  function resumeReplies() {
    for (let call = state.nameCalls - state.repliesDue; call < state.nameCalls; call++) logs.push(reply(call));
  }
  function replyToName(item) {
    if (item.nameReplied || !item.callsArgos) return false;
    item.nameReplied = true;
    readAloft(reply(state.nameCalls));
    state.repliesDue++;
    if (state.nameCalls < Number.MAX_SAFE_INTEGER) state.nameCalls++;
    return true;
  }
  /** 방송 하나를 띄운다. 지금 언어에 그 문구가 없으면 띄우지 않는다. */
  function air(item) {
    const words = item && (item.words ? read(item.words) : ticker.words(item));
    // 순서를 기다리는 동안 그 문구가 없는 언어로 바꿨으면 지나간다.
    if (!words) return false;
    if (item.trigger) {
      lastCombat = now;
      if (!item.override) lastOrdinary = now;
      remember(recentLands, item.mask);
    }
    else lastGlobal = now;
    const { channel, text } = words;
    const letter = 19 * letterPace(), typing = text.length * letter, holding = Math.max(shortestHold, text.length * 22 * letterPace());
    const noise = item.signalLost ? rules.signalLostNoiseMs : 0, glitch = item.glitchMs ?? 0;
    // 적은 재생 시간은 글자를 다 찍고 가장 짧게 머무는 시간보다 짧아지지 않는다. 비우면 지금 시간이다.
    const end = item.seconds === undefined ? typing + glitch + (noise || holding) : Math.max(item.seconds, typing + glitch + (noise || shortestHold));
    activeRadio = { ...item, channel, text, letter, typing, glitch, corrupted: words.glitch, interrupt: words.interrupt, noise,
      callsArgos: words.named, end, at: now, shown: -1 };
    // 워싱턴은 화면이 돌아온 순간에 이미 답한다. 방송을 끝내기 전 닫았다면 방송만 다시 들려준다.
    if (item.id === washington && state.washingtonPending) activeRadio.nameReplied = true;
    view.radioOpen(channel, text);
    if (words.log) readAloft(aside(() => [ticker.words(item)?.log ?? words.log], { urgent: true }));
    return true;
  }
  function stepRadio() {
    if (interrupt && now >= interrupt.at) { readAloft(aside(interrupt.lines, { urgent: true })); interrupt = undefined; }
    // 급한 무전은 떠 있는 일반 전투 무전만 닫고 들어간다. 닫은 무전은 다 보인 것이 아니라 기록에 남기지 않는다.
    if (activeRadio?.trigger && !activeRadio.override && now - activeRadio.at < activeRadio.end && urgentAt() >= 0) {
      activeRadio = undefined;
      silenced = false;
      view.radioClose();
    }
    if (!activeRadio && !air(takeRadio())) return;
    const item = activeRadio, elapsed = now - item.at;
    if (elapsed >= item.end) {
      const saveBroadcast = item.once;
      if (saveBroadcast) state.heard.add(item.slot ?? item.said ?? item.id);
      if (item.slot) remember(state.said[item.slot], item.id);
      if (item.id === washington) state.washingtonPending = false;
      if (replyToName(item) || saveBroadcast || item.slot) persist();
      if (item.interrupt) interrupt = { at: now + (item.interruptMs ?? 0), lines: () => ticker.words(item)?.interrupt ?? item.interrupt };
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
      if (item.id === washington && !item.nameReplied && replyToName(item)) {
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
    if (chars !== item.shown && (item.shown < 0 || chars === item.text.length || now - item.wrote >= pen)) { item.shown = chars; item.wrote = now; view.radioText(item.text.slice(0, chars), '', item.text.slice(chars)); }
  }

  return {
    state, canFinish, place, approachSillim, loop, district, water, travel, routeSelected, combat: combatEvent, notice, strikeRadio, killed, struck, fieldLog, hostileUnit,
    prime: ticker.prime, persist,
    /** `resortie` 는 결산 판의 재출격이다. 작전의 누적은 두고 진행률만 새 회차로 잰다. */
    deploy(lines, fresh, metres, resortie) {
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
        lastGlobal = lastCombat = lastOrdinary = -Infinity;
        state.pendingReturn = 0; state.reconPending = false;
        state.driven = state.kills = savedAt = 0; falls = hits = 0; recentLands.fill(0);
        hostileBatch = undefined; hostileLogs.length = 0; fieldLines.clear();
      } else {
        release(returning);
        release(opening);
      }
      newsStart = now; nextNews = 0;
      if (fresh || resortie) state.routeTotalM = state.routeTravelledM = state.nextProgressNews = 0;
      // 작전 화면에서 고른 길은 따로 알려 오지 않아 투입할 때 거리를 받는다.
      if (metres > 0 && Number.isFinite(metres)) measureRoute(metres);
      settle();
      review();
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
      talk.step(reading || talkedAt === undefined ? 0 : time - talkedAt, reading);
      talkedAt = time;
    },
    hush() { talk.clear(); },
  };
}
