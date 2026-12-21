// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
const sample = 60, late = 20, longGap = 400, many = 4, warm = 3, pixels = 4_665_600;
const minimum = sharp => Math.max(1, sharp * .5);
export const firstRatio = (sharp, points) => Math.min(sharp, Math.max(1, Math.sqrt(pixels / points)));

export function savedRatio(sharp, points, storage) {
  const cap = firstRatio(sharp, points), key = 'battle-ratio:' + sharp + ':' + Math.round(points / 500_000);
  let prior;
  try { storage ??= globalThis.localStorage; prior = Number(storage?.getItem(key)); } catch { /* 저장소를 막아도 전투는 열린다. */ }
  return {
    first: prior >= Math.min(minimum(sharp), cap) ? Math.min(prior * 1.2, cap) : cap,
    save(value) { try { storage?.setItem(key, value); } catch { /* 저장소를 막아도 전투는 열린다. */ } },
  };
}

export function battlePace(sharp, resize, { first = sharp, save } = {}) {
  const least = Math.min(first, minimum(sharp));
  let ratio = first, frames = 0, slow = 0, opening = warm, cuts = 0, elapsed = 0, since = -Infinity, before, stopped = false, saved = false;
  resize(ratio);
  return {
    get ratio() { return ratio; },
    frame(gap) {
      if (stopped || cuts === 3 || ratio <= least || gap > longGap) return;
      elapsed += gap;
      if (gap > late) slow++;
      if (++frames < sample) return;
      const count = slow;
      frames = slow = 0;
      if (opening > 0) { opening--; return; }
      if (elapsed - since < 8000) return;
      if (before !== undefined && count > before * .8) { stopped = true; return; }
      if (count < many) {
        if (!saved) { save?.(ratio); saved = true; }
        return;
      }
      before = count;
      since = elapsed;
      cuts++;
      ratio = Math.max(least, ratio * .9);
      resize(ratio);
      save?.(ratio);
      saved = true;
    },
  };
}
