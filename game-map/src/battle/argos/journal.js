// 정본: [아르고스 기록](../../../../game-mode/README.md#아르고스-기록)
const key = 'lq:argos-journal';
const limits = { radio: 80, log: 120 };

// 화면에 끝까지 표시한 묶음만 남긴다. 아직 열리지 않은 기록은 원본에서 가져오지 않는다.
export function journal(storage, reset) {
  let saved, pending;
  try {
    if (reset) storage?.removeItem(key);
    else saved = JSON.parse(storage?.getItem(key));
  } catch {}
  const entries = { radio: [], log: [] };
  for (const kind of Object.keys(entries)) {
    const rows = saved?.version === 1 && saved[kind];
    if (Array.isArray(rows)) entries[kind] = rows.filter(text =>
      typeof text === 'string' && text.length && text.length <= 8192).slice(-limits[kind]);
  }
  function flush() {
    if (pending === undefined) return;
    clearTimeout(pending);
    pending = undefined;
    try { storage?.setItem(key, JSON.stringify({ version: 1, ...entries })); } catch {}
  }
  return {
    append(kind, text) {
      if (!text || !Object.hasOwn(entries, kind)) return;
      const rows = entries[kind];
      rows.push(text);
      if (rows.length > limits[kind]) rows.shift();
      if (storage && pending === undefined) pending = setTimeout(flush, 900);
    },
    latest(kind) { return entries[kind].slice().reverse(); },
    flush,
  };
}
