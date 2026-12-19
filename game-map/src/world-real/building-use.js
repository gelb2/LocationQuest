// 정본: 설계서 6.3 (실제 사용 기록). 조각마다 건물이 무엇으로 그려졌는지 모은다.
// `kind`는 auto settings model, `fallback`은 null module parts settings error.
export const KINDS = ['auto', 'settings', 'model'];
export const FALLBACKS = ['module', 'parts', 'settings', 'error'];

/** 명소 모형이 대신하는 건물의 등록표. 건물키 → 모형 이름. 모형 모듈이 `register`로 올린다. */
export const modelRegistry = new Map();
export function register(key, model) { modelRegistry.set(key, model); }

export function makeBuildingUse(tile) {
  const rows = new Map();
  const row = key => {
    let each = rows.get(key);
    if (!each) rows.set(key, each = { key, tile, kind: 'auto', model: null, settings: null, fallback: null, civic: null, triangles: 0, topM: 0, floorsDrawn: 0, parts: [] });
    return each;
  };
  return {
    /** 건물 하나를 일반 건물 코드로 그림. 설정이 있으면 `settings`(덮어쓰기가 있을 때만). */
    drawn(item) {
      const each = row(item.sourceId ?? item.id);
      each.kind = item.overridden ? 'settings' : 'auto';
      each.settings = item.settings ? settingsHash(item.settings) : null;
      each.topM = +(item.heightM ?? 0).toFixed(2);
      each.floorsDrawn = item.floors ?? 0;
      return each;
    },
    /** 코드 모형이나 부품 모형이 그림. */
    model(key, name, extra = {}) { Object.assign(row(key), { kind: 'model', model: name }, extra); },
    /** 대체한 일: 일반 건물을 그린다. */
    fallback(key, reason) {
      if (!FALLBACKS.includes(reason)) throw new Error('알 수 없는 대체 이유 ' + reason);
      Object.assign(row(key), { kind: row(key).kind === 'model' ? 'auto' : row(key).kind, model: null, fallback: reason });
    },
    civic(key, kind) { row(key).civic = kind; },
    /** 조각 전체에 걸린 대체(모듈을 못 불러옴). 조각 건물마다 한 줄. */
    fallbackAll(buildings, reason) { for (const item of buildings) this.fallback(item.sourceId ?? item.id, reason); },
    list() { return [...rows.values()]; },
  };
}

/** 풀린 설정 글자의 12자 해시(FNV-1a 두 번). */
export function settingsHash(settings) {
  const text = JSON.stringify(settings);
  let a = 0x811c9dc5, b = 0x01000193;
  for (let i = 0; i < text.length; i++) { a = Math.imul(a ^ text.charCodeAt(i), 16777619) >>> 0; b = Math.imul(b + text.charCodeAt(i), 2246822519) >>> 0; }
  return (a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')).slice(0, 12);
}
