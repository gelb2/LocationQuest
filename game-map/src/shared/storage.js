// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 발사·피격·무전 중에는 키마다 마지막 상태만 표시한다. 직렬화도 저장 시점까지 미룬다.
export function battleStorage(target) {
  if (target === undefined) {
    try { target = globalThis.localStorage; } catch { /* 저장을 거부해도 이번 판은 진행한다. */ }
  }
  const dirty = new Map();
  function getItem(key) {
    if (dirty.has(key)) {
      const pending = dirty.get(key);
      return typeof pending === 'function' ? pending() : pending;
    }
    try { return target?.getItem(key) ?? null; } catch { return null; }
  }
  function commit(key) {
    if (!target || !dirty.has(key)) return;
    try {
      const value = getItem(key);
      if (value === null) target.removeItem(key);
      else if (target.getItem(key) !== value) target.setItem(key, value);
      dirty.delete(key);
    } catch { /* 다음 일시정지 때 다시 시도한다. */ }
  }
  return {
    getItem,
    mark(key, serialize) { dirty.set(key, serialize); },
    setItem(key, value) { dirty.set(key, String(value)); },
    removeItem(key) { dirty.set(key, null); },
    confirm(key, value) { dirty.set(key, String(value)); commit(key); },
    flush() { for (const key of dirty.keys()) commit(key); },
    get pending() { return dirty.size; },
  };
}
