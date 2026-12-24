// 정본: [무장고 저장](../../../design/BATTLE-CANON.md#무장고)
// 잔해·보유·장착·교전 규칙을 레코드 하나로 메모리에 둔다. 잔해는 메모리만 바꾸고, 사용자가 고른 값은 사본에 바로 적는다. 저장소는 flush() 한 곳에서만 연다.
import { DEFAULT_LOADOUT, OWN_LIMIT, ROE_MODES, SECONDARY_IDS, SLOT_IDS, WEAPON_CATALOG } from '../../../game-mode/src/weapons/catalog.js';
import { createArmoryStorage } from './armory-storage.js';

/** 바뀐 값을 늦어도 이 시간 뒤에 한 번에 적는다. */
export const FLUSH_DEBOUNCE_MS = 25000;
const LEGACY_ROE_KEY = 'lq.weaponTargetModes';

const object = value => value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const count = value => Number.isInteger(value) && value >= 0 ? value : 0;

/** 저장값을 지금 판의 모양으로 채운다. 모르는 값은 그대로 둔다. */
export function normalizeArmory(stored, legacyRoe) {
  const source = object(stored), owned = { ...object(source.owned) }, loadout = { ...object(source.loadout) };
  for (const [id, weapon] of Object.entries(WEAPON_CATALOG)) owned[id] = Math.max(weapon.defaultOwned, count(owned[id]));
  const roe = { ...object(source.roe ?? legacyRoe) };
  for (const [id, weapon] of Object.entries(WEAPON_CATALOG)) if (!ROE_MODES.includes(roe[id])) roe[id] = weapon.defaultRoe;
  // 적힌 자리를 먼저 채우고, 적힌 적 없는 자리에는 남은 처음 무기를 끼운다.
  const used = {};
  const take = id => SECONDARY_IDS.includes(id) && (used[id] ?? 0) < owned[id] && (used[id] = (used[id] ?? 0) + 1) > 0;
  for (const slot of SLOT_IDS) {
    const id = loadout[slot];
    if (id === undefined) continue;
    // 이 판이 모르는 무기는 남겨 둔다. 아는 무기가 보유 수를 넘으면 비운다.
    if (typeof id !== 'string' || SECONDARY_IDS.includes(id) && !take(id)) loadout[slot] = null;
  }
  for (const slot of SLOT_IDS) if (loadout[slot] === undefined) loadout[slot] = take(DEFAULT_LOADOUT[slot]) ? DEFAULT_LOADOUT[slot] : null;
  return { ...source, version: Math.max(1, count(source.version)), revision: count(source.revision), scrap: count(source.scrap), owned, loadout, roe };
}

export function createArmoryState({ storage = createArmoryStorage(), delay = FLUSH_DEBOUNCE_MS, legacy = readLegacyRoe } = {}) {
  let record = normalizeArmory(null), dirty = false, timer, writing, loading, api;

  function schedule() {
    if (timer === undefined) timer = setTimeout(flush, delay);
  }
  function mark() {
    dirty = true;
    schedule();
  }
  /** 사용자가 고른 장착·교전 규칙·구매는 앱이 곧바로 죽어도 남도록 사본에 바로 적는다. */
  function choose() {
    mark();
    copy();
  }
  function copy() {
    record.revision++;
    storage.mirror?.(record);
  }
  async function write() {
    dirty = false;
    record.revision++;
    if (await storage.save(record)) return true;
    dirty = true;
    return false;
  }
  /** 저장을 여는 곳은 여기뿐이다. 적는 중에 바뀌면 그 뒤에 한 번 더 적는다. */
  function flush() {
    if (writing) { if (dirty) copy(); return writing; }
    if (!dirty) return Promise.resolve();
    clearTimeout(timer); timer = undefined;
    writing = (async () => {
      try { if (await write() && dirty) await write(); }
      finally {
        writing = undefined;
        if (dirty) schedule(); else { clearTimeout(timer); timer = undefined; }
      }
    })();
    return writing;
  }

  return api = {
    get record() { return record; },
    get dirty() { return dirty; },
    flush,
    /** 처음 한 번만 읽는다. */
    load() {
      // 화면이 있으면 가려지거나 닫힐 때 적는다.
      if (!loading && globalThis.window) api.watch();
      loading ??= storage.load().then(stored => {
        const old = stored ? undefined : legacy();
        record = normalizeArmory(stored, old);
        if (old) mark();
        return record;
      });
      return loading;
    },
    /** 부포를 자리에 끼운다. 남은 것이 없으면 끼워져 있던 자리에서 옮겨 온다. */
    equip(slot, id) {
      if (!SLOT_IDS.includes(slot) || !SECONDARY_IDS.includes(id) || !record.owned[id] || record.loadout[slot] === id) return false;
      let used = 0, from;
      for (const other of SLOT_IDS) if (record.loadout[other] === id) { used++; from ??= other; }
      if (used >= record.owned[id]) record.loadout[from] = null;
      record.loadout[slot] = id;
      choose();
      return true;
    },
    unequip(slot) {
      if (!SLOT_IDS.includes(slot) || !record.loadout[slot]) return false;
      record.loadout[slot] = null;
      choose();
      return true;
    },
    setRoe(id, mode) {
      if (!Object.hasOwn(WEAPON_CATALOG, id) || !ROE_MODES.includes(mode) || record.roe[id] === mode) return false;
      record.roe[id] = mode;
      choose();
      return true;
    },
    /** 잔해로 한 문을 더 산다. 모자라거나 자리 수만큼 가졌으면 사지 않는다. */
    buy(id) {
      const price = WEAPON_CATALOG[id]?.cost;
      if (!SECONDARY_IDS.includes(id) || !price || record.owned[id] >= OWN_LIMIT || record.scrap < price) return false;
      record.scrap -= price;
      record.owned[id]++;
      choose();
      return true;
    },
    /** 노획 잔해를 더한다. */
    addScrap(amount) {
      if (!Number.isInteger(amount) || record.scrap + amount < 0 || !amount) return false;
      record.scrap += amount;
      mark();
      return true;
    },
    /** 화면을 덮거나 닫을 때 적는다. */
    watch(page = globalThis.window, doc = globalThis.document, signal) {
      page.addEventListener('pagehide', flush, { signal });
      doc.addEventListener('visibilitychange', () => { if (doc.hidden) flush(); }, { signal });
    },
  };
}

function readLegacyRoe() {
  try { return JSON.parse(globalThis.localStorage.getItem(LEGACY_ROE_KEY)) ?? undefined; } catch { return undefined; }
}

/** 전투와 무장고가 함께 쓰는 하나. */
export const armory = createArmoryState();
