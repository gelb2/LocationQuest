import log from './argos-log.json' with { type: 'json' };
import radio from './argos-radio.json' with { type: 'json' };
import extra from './argos-extra.json' with { type: 'json' };
import { epsg5186 } from '../../mapped/tile-index.js';
import { reconCopy } from './recon-copy.js';

export const places = new Map(log.nodes.map(node => [node.id, node]));
const sillim = 'sillim_dong', park = 'han_river_park', [euljiro, hongdae] = log.nodes.map(node => node.id);
export const sillimCenter = places.get(sillim).coords;
const projected = ({ lng, lat }) => epsg5186(lng, lat);
const [sillimEast, sillimNorth] = projected(sillimCenter);
const reconTargets = log.nodes.filter(node => node.tier === 'PASS_THROUGH').map(node => {
  const [east, north] = projected(node.coords);
  return { node, distance: (east - sillimEast) ** 2 + (north - sillimNorth) ** 2 };
}).sort((a, b) => b.distance - a.distance).map(({ node }) => node);
const empty = log.emptyDistrictFallback, districts = new Set(empty.unmappedDistricts);
const news = radio.timedGlobalNews.map(item => ({ ...item, text: item.ticker }));
const linked = new Map([...radio.nodeLinkedCrises, extra.earlyRadio].map(item => [item.id, item]));
const stages = extra.stages.map((item, i) => ({ ...item, id: 'STAGE_' + (i + 1) }));
const combat = new Map(radio.combatRadioEvents.map(item => [item.trigger, item]));
const broadcasts = new Set([...linked.keys(), ...news.map(item => item.id), ...stages.map(item => item.id)]);
const key = 'lq:argos', version = 1;

const valid = (values, allowed) => new Set(Array.isArray(values) ? values.filter(value => allowed.has(value)) : []);
const nonnegative = value => Number.isSafeInteger(value) && value >= 0;
const chapterNumbers = new Set(Array.from({ length: 11 }, (_, i) => i + 1));
const returnChapters = [9, 10, 11];
const reconChapters = [5, 6, 7];
const twoDigits = number => String(number).padStart(2, '0');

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
  const awaitingEuljiro = data.awaitingEuljiro ?? (loops >= 1 && scanned.has(sillim));
  return {
    visited: valid(data.visited, places), scanned, empty: valid(data.empty, districts),
    chapters, heard: valid(data.heard, broadcasts), loops,
    early: data.early === true,
    awaitingEuljiro: awaitingEuljiro === true && returnChapters.some(number => !chapters.has(number)),
    reconPending: data.reconPending === true && reconChapters.some(number => !chapters.has(number)),
    reading: chapters.has(reading?.chapter) && nonnegative(reading.offset) ? { chapter: reading.chapter, offset: reading.offset } : { chapter: 1, offset: 0 },
  };
}

function save(storage, state) {
  try {
    storage?.setItem(key, JSON.stringify(state, (_, value) => value instanceof Set ? [...value] : value));
  } catch {}
}

export function createArgos({ storage, reset, random = Math.random, view, reboot = () => {} }) {
  const state = readArgos(storage, reset);
  const persist = () => save(storage, { version, ...state });
  const logs = [], memories = [], fieldLines = new Map(), fieldTimes = new Map();
  const global = [], combatQueue = [], waterSeen = new Set(), here = new Set();
  let now = 0, nextNews = 0, lastGlobal = -Infinity, lastCombat = -Infinity, engaged = false;
  let activeLog, activeRadio, interrupt, pendingReboot = false, lastSillim = -1, distance = 0, lastMemory = -1;
  let boot, bootAt = Infinity, silenced = false;
  let insideRecon = false, reconQueued = false;
  const canFinish = () => state.scanned.has(euljiro) && state.scanned.has(hongdae);

  function addChapter(number, recovered = false) {
    if (state.chapters.has(number)) return;
    state.chapters.add(number);
    if (!recovered) fieldLog('> ARCHIVE_UNLOCKED: ZERO-DAY // ' + twoDigits(number));
    view.unlock?.(number);
  }
  function fieldLog(line) {
    if (!fieldLines.has(line) && now - (fieldTimes.get(line) ?? -Infinity) >= 5000) fieldLines.set(line, [line]);
  }
  function queueRadio(item) {
    if (item && activeRadio?.id !== item.id && !state.heard.has(item.id) && !global.some(queued => queued.id === item.id)) global.push(item);
  }
  function block(node, done) {
    logs.push({ lines: node.argosLog, duration: node.stopToScan ? node.scanDurationMs : 0, done });
    queueRadio(linked.get(node.externalEventId));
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
    const lines = [reconCopy.header, reconCopy.gap.replace('{N}', missing.length), reconCopy.action.replace('{N}', missing.length)];
    for (const [i, number] of missing.entries()) {
      const node = number === 5 ? places.get(park) : targets.shift();
      lines.push(reconCopy.report.replace('{번호}', twoDigits(i + 1)).replace('{장소 이름}', node.name));
      lines.push(reconCopy.recovered.replace('{장 번호}', twoDigits(number)));
    }
    lines.push(reconCopy.verdict);
    reconQueued = state.reconPending = true;
    persist();
    block({ argosLog: lines }, () => {
      for (const number of missing) addChapter(number, true);
      reconQueued = state.reconPending = false;
      review();
      persist();
    });
  }
  function place({ id, phase }) {
    const node = places.get(id);
    if (!node) return;
    if (phase === 'leave') { here.delete(id); return; }
    if (phase !== 'enter' && phase !== 'scanned') return;
    const returning = id === euljiro && phase === 'enter' && state.awaitingEuljiro;
    if (id === sillim) {
      if (phase !== 'scanned') return;
      if (!canFinish()) {
        if (!state.early) { state.early = true; block(extra.early); persist(); }
        else queueRadio(extra.earlyRadio);
        return;
      }
      if (pendingReboot || lastSillim === state.loops) return;
      lastSillim = state.loops;
      pendingReboot = true;
      block(node, () => {
        pendingReboot = false;
        state.awaitingEuljiro = returnChapters.some(number => !state.chapters.has(number));
        if (state.awaitingEuljiro) persist();
        reboot(lastSillim + 1);
      });
    } else if (!here.has(id)) {
      here.add(id);
      block(node);
    } else if (!returning && (phase === 'enter' || state.scanned.has(id))) return;
    if (returning) {
      state.awaitingEuljiro = false;
      for (const number of returnChapters) addChapter(number);
    }
    state.visited.add(id);
    if (phase === 'scanned') state.scanned.add(id);
    review();
    persist();
  }
  function loop(count) {
    if (!nonnegative(count) || count <= state.loops) return;
    state.loops = count;
    here.clear();
    review();
    persist();
  }
  function district(name) {
    if (!districts.has(name) || state.empty.has(name)) return;
    state.empty.add(name);
    const [low, high] = empty.homogenizationRange;
    const rate = (low + Math.floor(random() * (Math.round((high - low) * 10) + 1)) / 10).toFixed(1);
    block({ argosLog: empty.template.map(line => line.replace('{DISTRICT_NAME}', name).replace('{HOMOGENIZATION}', rate)) });
    review();
    persist();
  }
  function water({ kind, name }) {
    if (kind !== 'river' && (kind !== 'bridge' || typeof name !== 'string' || !name.trim())) return;
    const id = kind === 'river' ? 'river' : 'bridge:' + name;
    if (waterSeen.has(id)) return;
    waterSeen.add(id);
    const entry = extra.water[kind];
    block({ argosLog: entry.argosLog.map(line => line.replace('{BRIDGE_NAME}', () => name)) });
    queueRadio({ ...entry, id, priority: 2 });
    if (kind === 'bridge') fieldLog('> BRIDGE_TRANSIT: ' + name);
  }
  function travel(metres) {
    if (!(metres > 0 && Number.isFinite(metres))) return;
    distance += metres;
    if (distance < log.meta.randomPoolIntervalM) return;
    distance %= log.meta.randomPoolIntervalM;
    const pool = log.randomCachePool, count = pool.length;
    lastMemory = (lastMemory + 1 + Math.floor(random() * (lastMemory < 0 ? count : count - 1))) % count;
    memories.push(pool[lastMemory]);
  }
  function combatEvent(trigger) {
    const event = combat.get(trigger);
    if (!event || (trigger === 'FIRST_ENGAGEMENT' && engaged)) return;
    if (combatQueue.some(item => item.trigger === trigger)) return;
    if (!event.overrideCooldown && now - lastCombat < radio.meta.combatCooldownMs && trigger !== 'FIRST_ENGAGEMENT') return;
    if (trigger === 'FIRST_ENGAGEMENT') engaged = true;
    const line = event.lines[Math.floor(random() * event.lines.length)];
    combatQueue.push({ ...line, trigger, channel: line.unit, override: event.overrideCooldown });
  }
  function takeLog() {
    if (boot && now >= bootAt) { logs.unshift({ lines: boot, duration: 380 }); boot = undefined; }
    if (logs.length) return logs.shift();
    if (memories.length) { block(memories.shift()); return logs.shift(); }
    for (const [line, lines] of fieldLines) {
      fieldLines.delete(line);
      fieldTimes.set(line, now);
      return { lines };
    }
  }
  function stepLog() {
    if (!activeLog) {
      if (boot && now < bootAt) return;
      const item = takeLog();
      if (!item) return;
      const count = item.lines.reduce((sum, line) => sum + (line.startsWith('[') ? 0 : 1), 0);
      const each = item.duration ? item.duration / Math.max(1, count) : 575;
      activeLog = { ...item, index: 0, each, at: now, shown: -1 };
      view.logOpen();
    }
    const item = activeLog;
    while (item.index < item.lines.length) {
      const line = item.lines[item.index], duration = line.startsWith('[') ? 0 : item.each;
      if (item.shown === -1) view.logLine();
      const chars = duration ? Math.min(line.length, 1 + Math.floor(line.length * (now - item.at) / duration)) : line.length;
      if (chars !== item.shown) { item.shown = chars; view.logText(chars === line.length ? line : line.slice(0, chars)); }
      if (now < item.at + duration) return;
      item.index++;
      item.at += duration;
      item.shown = -1;
    }
    view.logClose();
    activeLog = undefined;
    item.done?.();
  }
  function takeRadio() {
    while (nextNews < news.length && state.heard.has(news[nextNews].id)) nextNews++;
    if (nextNews < news.length && now >= news[nextNews].triggerTimeSec * 1000) return news[nextNews++];
    if (global.length && now - lastGlobal >= log.meta.globalBroadcastCooldownMs) {
      let first = -1, priority = Infinity;
      for (let i = 0; i < global.length; i++) {
        const item = global[i], rank = item.priority ?? 4;
        if (item.log && (activeLog || logs.length || boot)) continue;
        if (rank < priority) { first = i; priority = rank; }
      }
      if (first >= 0) return global.splice(first, 1)[0];
    }
    const ready = now - lastCombat >= radio.meta.combatCooldownMs;
    for (let i = 0; i < combatQueue.length; i++) if (ready || combatQueue[i].override) return combatQueue.splice(i, 1)[0];
  }
  function stepRadio() {
    if (interrupt && now >= interrupt.at) { logs.push({ lines: interrupt.lines }); interrupt = undefined; }
    if (!activeRadio) {
      const item = takeRadio();
      if (!item) return;
      if (item.trigger) lastCombat = now;
      else lastGlobal = now;
      const typing = item.text.length * 19, holding = Math.max(1600, item.text.length * 22);
      const glitch = item.glitchHijack?.enabled ? item.glitchHijack : undefined;
      const noise = item.signalLost ? radio.meta.radioAudioCue.signalLostNoiseMs : 0;
      activeRadio = { ...item, typing, glitch, noise, end: typing + (glitch?.durationMs ?? 0) + (noise || holding), at: now, shown: -1 };
      if (item.log) logs.push({ lines: [item.log] });
      view.radioOpen(item.channel);
    }
    const item = activeRadio, elapsed = now - item.at;
    if (elapsed >= item.end) {
      if (broadcasts.has(item.id)) { state.heard.add(item.id); persist(); }
      if (item.argosInterruptLog) interrupt = { at: now + item.argosInterruptDelayMs, lines: item.argosInterruptLog };
      activeRadio = undefined;
      view.radioClose();
      return;
    }
    const glitchAt = Math.floor(item.typing * .55);
    let typed = elapsed;
    if (item.glitch && elapsed >= glitchAt) {
      if (elapsed < glitchAt + item.glitch.durationMs) {
        if (item.shown !== -2) { item.shown = -2; view.radioText(item.glitch.corruptedText, 'glitch'); }
        return;
      }
      typed -= item.glitch.durationMs;
    }
    if (item.noise && typed >= item.typing) {
      if (!silenced) { silenced = true; view.radioText(item.text, 'noise'); }
      return;
    }
    silenced = false;
    const chars = Math.min(item.text.length, 1 + Math.floor(typed / 19));
    if (chars !== item.shown) { item.shown = chars; view.radioText(item.text.slice(0, chars), ''); }
  }

  return {
    state, place, approachSillim, loop, district, water, travel, combat: combatEvent, fieldLog,
    start(lines) { boot = lines; bootAt = 1000; review(); persist(); },
    read(chapter, offset) {
      if (state.chapters.has(chapter) && nonnegative(offset) && (chapter !== state.reading.chapter || offset !== state.reading.offset)) {
        state.reading = { chapter, offset };
        persist();
      }
    },
    step(time) { now = time; stepRadio(); stepLog(); },
  };
}
