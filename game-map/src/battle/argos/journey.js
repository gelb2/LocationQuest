// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-기록)
// 길 위의 일. 장소에 들르고, 을지로3가에서 다음 바퀴의 길을 받고, 신림동에서 화면을 다시 켠다. 행정동과 물을 지난 기록도 여기서 낸다.
import rules from './rules.json' with { type: 'json' };
import { argosCopy, argosLine } from '../copy/argos.js';
import { fill, placeName } from '../../shared/copy/index.js';
import { aside, later, placeItem, read, reentryLines, unlockLine } from './phrases.js';
import { nonnegative } from './saved.js';
import { districts, euljiro, places, returnChapters, sillim } from './tables.js';

const earlyRadio = 'RADIO_SILLIM_EARLY';

export function argosJourney({ ticker, state, persist, random, log, radio, chapters, reboot, euljiroReady, routePrinted }) {
  const waterSeen = new Set(), here = new Set();
  let pendingReboot = false, lastSillim = -1, euljiroLog, euljiroRound = -1, waitingRoutes = [];
  /** 장소의 기록을 올린다. 방송을 따로 주지 않으면 그 장소의 방송을 묶는다. */
  function block(lines, node, done, said = radio.tie(node?.radio)) { log.push(placeItem(lines, node, done, radio.cue(said))); }
  /** 첫 티커는 기록과 함께 연다. 마지막 티커와 기록을 모두 읽은 뒤에 두 사람의 대화가 이어진다. */
  function blockWithEcho(id, node) {
    const sequence = radio.sequence(node.radio, node.sequence);
    log.push({ ...placeItem(() => argosCopy().places[id], node, undefined, sequence.cue),
      read() {
        sequence.logged();
        log.read(aside(() => argosCopy().echoes[id], { urgent: true, bare: true, ready: sequence.ready, read: sequence.release }));
      } });
  }
  /** 운영 화면에서 더한 장소. 말풍선과 티커 가운데 넣은 것만 내고, 둘 다 비었으면 아무것도 올리지 않는다. */
  function blockOwn(id, node) {
    const said = radio.tie(node.radio);
    if (said || argosCopy().places[id]?.length) block(() => argosCopy().places[id] ?? [], node, undefined, said);
  }
  function enterEuljiro(node, count) {
    here.add(euljiro);
    euljiroRound = count;
    const entry = { routes: waitingRoutes, finished: false };
    euljiroLog = entry;
    waitingRoutes = [];
    const lines = later(() => count ? reentryLines(count) : argosCopy().places[euljiro]);
    // 글자가 깨지는 세 번째 진입부터는 한 장에 담고, 지난 대화를 다시 받는다는 표시를 붙이지 않는다.
    log.push({
      cue: radio.cue(radio.tie(node.radio)), lines, duration: node.scanDurationMs, place: true, aloft: true, recall: count < 2, whole: count >= 2, irregular: count === 2, cursor: count >= 3,
      done() {
        entry.finished = true;
        const unlocked = [];
        if (count && state.awaitingEuljiro) {
          state.awaitingEuljiro = false;
          for (const number of returnChapters) if (chapters.open(number, false)) unlocked.push(number);
        }
        if (count) persist();
        if (entry.routes.length) { const routes = [...entry.routes]; log.next({ lines: () => routes.map(read) }); }
        if (unlocked.length) log.next(aside(() => unlocked.map(unlockLine)));
        if (entry === euljiroLog && here.has(euljiro)) euljiroReady();
      },
    });
  }
  function routeSelected({ stops, km, token }) {
    if (!Array.isArray(stops) || !stops.length || !stops.every(name => typeof name === 'string' && name.trim()) || !Number.isFinite(km) || km < 0) return;
    const names = [...stops], line = later(() => argosLine('route', { STOPS: names.map(placeName).join(' → '), KM: km.toFixed(1) }));
    if (Number.isSafeInteger(token)) log.push({ lines: () => [line()], done: () => routePrinted(token) });
    else if (euljiroLog?.finished) log.push({ lines: () => [line()] });
    else (euljiroLog?.routes ?? waitingRoutes).push(line);
    // 토큰이 붙는 것은 을지로3가에서 새로 고른 다음 바퀴의 길이다. 그 밖에는 가던 길을 바꾸거나 다시 알린 것이라 달린 거리를 둔다.
    if (Number.isSafeInteger(token)) radio.newRoute();
    radio.measure(km * 1000);
    persist();
  }
  function place({ id, phase }) {
    const node = places.get(id);
    if (!node) return;
    if (phase === 'leave') { here.delete(id); return; }
    if (phase !== 'enter' && phase !== 'scanned') return;
    if (id === sillim) {
      if (phase !== 'scanned') return;
      if (!chapters.canFinish()) {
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
    } else if (node.own && !here.has(id)) {
      here.add(id);
      blockOwn(id, node);
    } else if (!here.has(id)) {
      here.add(id);
      if (node.sequence) blockWithEcho(id, node); else block(() => argosCopy().places[id], node);
    } else if (phase === 'enter' || state.scanned.has(id)) return;
    state.visited.add(id);
    if (phase === 'scanned') state.scanned.add(id);
    chapters.review();
    persist();
  }
  function loop(count) {
    if (!nonnegative(count) || count <= state.loops) return;
    const before = state.loops;
    state.loops = count;
    radio.newRoute();
    if (count >= state.pendingReturn) state.pendingReturn = 0;
    radio.lap();
    chapters.passed('loops', before);
    const inEuljiro = euljiroRound === count && here.has(euljiro);
    here.clear();
    if (inEuljiro) here.add(euljiro);
    chapters.review();
    persist();
  }
  function district(name) {
    if (!districts.has(name) || state.empty.has(name)) return;
    state.empty.add(name);
    const [low, high] = rules.empty.range;
    const rate = (low + Math.floor(random() * (Math.round((high - low) * 10) + 1)) / 10).toFixed(1);
    block(() => argosCopy().empty.map(line => fill(line, { DISTRICT: placeName(name), RATE: rate })));
    chapters.review();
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
    if (kind === 'bridge') log.fieldLog(() => argosLine('bridge', { NAME: placeName(name) }), true);
  }
  return {
    routeSelected, place, loop, district, water,
    clear(fresh) {
      here.clear(); waterSeen.clear();
      euljiroLog = undefined; waitingRoutes = [];
      pendingReboot = false; lastSillim = -1;
      if (fresh) { state.visited.clear(); state.scanned.clear(); state.empty.clear(); state.early = false; state.pendingReturn = 0; }
    },
  };
}
