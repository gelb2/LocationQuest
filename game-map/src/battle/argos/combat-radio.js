// 정본: [지도 전투](../../../../design/BATTLE-CANON.md#아르고스-문구)
// 전투 무전. 상황마다 하나만 기다리고, 급한 무전끼리와 일반 무전끼리 간격을 둔다. 급한 무전은 떠 있는 일반 무전을 닫고 끼어든다.
import rules from './rules.json' with { type: 'json' };
import { fill } from '../../shared/copy/index.js';
import { landsKept, maskOf, remember } from '../copy/ticker.js';
import { read } from './phrases.js';
import { beat } from '../breach.js';

const combat = new Map(rules.combat.map(item => [item.trigger, item]));
// 이 시간 안에 이만큼 격파하거나 맞으면 한 번 울리고 처음부터 다시 센다.
const wipe = { kills: 4, ms: 15000 }, ricochet = { hits: 8, ms: 10000 };

export function combatRadio(ticker, state, random, now) {
  const combatQueue = [], askedAt = new Map(rules.combat.map(({ trigger }) => [trigger, 0]));
  // 최근 전투 무전의 나라. 상황을 가리지 않고 하나다.
  const recentLands = new Array(landsKept).fill(0);
  const fallen = new Float64Array(wipe.kills), fallenLands = new Array(wipe.kills).fill(undefined), struckAt = new Float64Array(ricochet.hits);
  // `cueing` 은 발동 말풍선이 아직 열리지 않았다는 뜻이고, `opened` 는 열린 시각이다. 짝 무전은 그 `beat` 뒤에 나간다.
  let lastUrgent = -Infinity, lastOrdinary = -Infinity, engaged = false, falls = 0, hits = 0, pairs = 0, cueing = false, opened = -Infinity;
  /** 타격에 딸린 무전. 급한 전투 무전과 같은 차례를 쓰고, 기다리던 앞 무전은 새것으로 바꾼다. */
  function strikeRadio(lines, values, ...countries) { queueStrike(undefined, lines, values, countries); }
  /** 발동 알림의 말풍선과 짝인 무전. 말풍선이 열리고 `beat` 뒤에 떠 있는 방송을 닫고 나간다. */
  function pairRadio(lines, values, ...countries) { queueStrike(++pairs, lines, values, countries); }
  function queueStrike(pair, lines, values, countries) {
    for (let i = combatQueue.length - 1; i >= 0; i--) if (combatQueue[i].words) combatQueue.splice(i, 1);
    const words = i => () => {
      const said = read(lines)[i], known = read(values);
      return said ? { channel: fill(said[0], known), text: fill(said[1], known) } : null;
    };
    for (let i = read(lines).length - 1; i >= 0; i--) combatQueue.unshift({ trigger: 'BREACH', override: true, said: 'BREACH', pair, mask: maskOf(countries), words: words(i) });
  }
  function combatEvent(trigger, land) {
    const event = combat.get(trigger);
    if (!event || (trigger === 'FIRST_ENGAGEMENT' && engaged)) return;
    // 같은 상황은 하나만 기다린다. 일반 무전은 상황을 가리지 않고 하나만 기다린다.
    for (let i = 0; i < combatQueue.length; i++) if (combatQueue[i].trigger === trigger || (!event.override && !combatQueue[i].override)) return;
    // 간격은 일반 무전끼리 잰다. 급한 무전이 이어져도 일반 무전이 나온다.
    if (!event.override && now() - lastOrdinary < rules.combatCooldownMs && trigger !== 'FIRST_ENGAGEMENT') return;
    let shun = 0;
    for (let i = 0; i < landsKept; i++) shun |= recentLands[i];
    const said = ticker.pick(trigger, random(), state.heard, land, shun);
    if (!said) return;
    if (trigger === 'FIRST_ENGAGEMENT') engaged = true;
    askedAt.set(trigger, now());
    combatQueue.push(said);
  }
  /** 짧은 사이에 몰린 격파는 그 가운데 가장 많은 나라의 무전을 부른다. */
  function killed(land) {
    fallen[falls % wipe.kills] = now();
    fallenLands[falls % wipe.kills] = land;
    falls++;
    if (falls < wipe.kills || now() - fallen[falls % wipe.kills] > wipe.ms) return;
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
    struckAt[hits % ricochet.hits] = now();
    hits++;
    if (hits < ricochet.hits || now() - struckAt[hits % ricochet.hits] > ricochet.ms) return;
    hits = 0;
    combatEvent('RICOCHET_SATURATION', land);
  }
  /** 바로 끼어들 수 있는 급한 무전의 자리. 없으면 -1. 타격 무전은 간격을 두지 않고 줄의 맨 앞에 있다. 오래 기다린 무전은 이미 지난 일이라 버린다. */
  function urgentAt() {
    for (let i = 0; i < combatQueue.length; i++) {
      const item = combatQueue[i];
      if (!item.override) continue;
      if (item.words) return i;
      if (now() - askedAt.get(item.trigger) > rules.urgentStaleMs) { combatQueue.splice(i--, 1); continue; }
      if (now() - lastUrgent >= (item.gap ?? rules.urgentCooldownMs)) return i;
    }
    return -1;
  }
  return {
    event: combatEvent, strike: strikeRadio, pair: pairRadio, killed, struck,
    /** 기다리는 짝 무전의 번호. 없으면 undefined. 줄의 맨 앞에 선다. */
    get paired() { return combatQueue[0]?.pair; },
    /** 발동 말풍선을 줄에 세웠다. */
    cue() { cueing = true; },
    /** 그 말풍선이 열렸거나, 열 말풍선이 없다. */
    lead() { if (cueing) { cueing = false; opened = now(); } },
    takePair() { if (combatQueue[0]?.pair && !cueing && now() - opened >= beat * 1000) return combatQueue.shift(); },
    urgent: () => urgentAt() >= 0,
    takeUrgent() { const at = urgentAt(); if (at >= 0) return combatQueue.splice(at, 1)[0]; },
    /** 간격이 지난 일반 무전 가운데 앞 순위의 것. */
    take() {
      let first = -1, priority = Infinity;
      for (let i = 0; i < combatQueue.length; i++) {
        const item = combatQueue[i], rank = item.priority ?? 4;
        if (item.override || now() - lastOrdinary < (item.gap ?? rules.combatCooldownMs)) continue;
        if (rank < priority) { first = i; priority = rank; }
      }
      if (first >= 0) return combatQueue.splice(first, 1)[0];
    },
    /** 이 무전이 나갔다. 간격과 최근 나라를 적는다. */
    aired(item) {
      if (!item.override) lastOrdinary = now(); else if (!item.words) lastUrgent = now();
      remember(recentLands, item.mask);
    },
    clear() { combatQueue.length = 0; cueing = false; engaged = false; lastUrgent = lastOrdinary = -Infinity; falls = hits = 0; recentLands.fill(0); },
  };
}
