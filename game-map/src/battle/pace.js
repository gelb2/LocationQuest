// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
const sample = 60, late = 20, longGap = 400, many = 4, warm = 3, pixels = 4_665_600;
const minimum = sharp => Math.max(1, sharp * .5);
// 터치 기기가 지도와 전투를 처음 그리는 화소 수. 짧은 변이 600점보다 작으면 휴대전화로 본다.
const phonePixels = 900_000, tabletPixels = 1_440_000;
export const touchRatio = (sharp, width, height) => Math.min(sharp, Math.max(1, Math.sqrt((Math.min(width, height) < 600 ? phonePixels : tabletPixels) / (width * height))));
/** 터치 기기는 1배가 될 때까지 줄인다. 느린 만큼 한 번에 줄이고 4초 뒤에 다시 본다. 8초마다 10%씩이면 60장이 될 때까지 30초가 걸렸다. */
export const touchPace = { most: Infinity, wait: 4000, heavy: 20 };
export const firstRatio = (sharp, points) => Math.min(sharp, Math.max(1, Math.sqrt(pixels / points)));

export function savedRatio(sharp, points, storage) {
  const cap = firstRatio(sharp, points), key = 'battle-ratio:' + Number(sharp.toFixed(2)) + ':' + Math.round(points / 500_000);
  let prior;
  try { storage ??= globalThis.localStorage; prior = Number(storage?.getItem(key)); } catch { /* 저장소를 막아도 전투는 열린다. */ }
  return {
    first: prior >= Math.min(minimum(sharp), cap) ? Math.min(prior * 1.2, cap) : cap,
    save(value) { try { storage?.setItem(key, value); } catch { /* 저장소를 막아도 전투는 열린다. */ } },
  };
}

export function battlePace(sharp, resize, { first = sharp, save, most = 3, wait = 8000, heavy = 30 } = {}) {
  const least = Math.min(first, minimum(sharp));
  let ratio = first, frames = 0, slow = 0, opening = warm, cuts = 0, elapsed = 0, since = -Infinity, opened = 0, before, beforeMean, stoppedMean, saved = false;
  resize(ratio);
  return {
    get ratio() { return ratio; },
    frame(gap) {
      if (cuts === most || ratio <= least || gap > longGap) return;
      elapsed += gap;
      if (gap > late) slow++;
      if (++frames < sample) return;
      const count = slow, mean = (elapsed - opened) / sample;
      frames = slow = 0;
      opened = elapsed;
      if (opening > 0) { opening--; return; }
      if (elapsed - since < wait) return;
      // 화소를 줄여도 빨라지지 않아 멈춘 뒤, 기기가 뜨거워져 한 장이 20% 더 느려지면 다시 줄인다.
      if (stoppedMean !== undefined) {
        if (mean <= stoppedMean * 1.2) return;
        stoppedMean = before = undefined;
      }
      // 모든 장이 늦는 기기에서는 늦은 장의 수가 그대로여도 한 장의 시간이 줄었으면 이어서 낮춘다.
      if (before !== undefined && count > before * .8 && mean > beforeMean * .95) { stoppedMean = mean; return; }
      if (count < many) {
        before = undefined;
        if (!saved) { save?.(ratio); saved = true; }
        return;
      }
      before = count;
      beforeMean = mean;
      since = elapsed;
      cuts++;
      ratio = Math.max(least, ratio * (mean > heavy ? Math.min(.9, Math.max(.75, Math.sqrt(1000 / 60 / mean))) : .9));
      resize(ratio);
      save?.(ratio);
      saved = true;
    },
  };
}
