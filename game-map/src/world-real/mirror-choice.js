// 정본: [강의 거울](../../../design/RENDERING-STRATEGY-CANON.md)
// 거울은 한 장에 하나다. 높이가 다른 물이 함께 보이면 화면에서 가장 넓은 물의 수면에 거울을 놓는다.
/** 강을 뜻하는 수면 값. 강의 수면은 자리마다 달라 `beforePicture`가 정한다. */
export const riverLevel = -1e9;
/** 두 물의 수면이 이만큼(m) 안이면 한 거울을 함께 읽는다. */
export const sameLevel = .15;
const rooms = 16, clearly = 2, fade = .3;

/** 한 프레임에 `begin()`, 보이는 물 칸마다 `offer(level, area, away)`, 끝으로 `settle(now)`를 부른다. 프레임마다 새로 만드는 것이 없다. */
export function mirrorChoice() {
  const levels = new Float64Array(rooms), sizes = new Float64Array(rooms), nearest = new Float64Array(rooms);
  let count = 0, before;
  const slot = level => { for (let i = 0; i < count; i++) if (Math.abs(levels[i] - level) <= sameLevel) return i; return -1; };
  const choice = {
    /** 고른 물의 수면과 가장 가까운 거리(m), 거울을 섞는 정도(0~1), 이번에 물을 바꿨는지. */
    level: undefined, away: Infinity, strength: 1, changed: false,
    begin() { count = 0; },
    /** 넓이 `area`(㎡)의 물이 `away`m 밖에 보인다. 비스듬히 보는 수면은 거리의 세제곱에 반비례해 작아진다. */
    offer(level, area, away) {
      let i = slot(level);
      if (i < 0) { if (count === rooms) return; i = count++; levels[i] = level; sizes[i] = 0; nearest[i] = Infinity; }
      sizes[i] += area / (away + 30) ** 3;
      nearest[i] = Math.min(nearest[i], away);
    },
    /** 보이는 물이 없으면 false. 고른 물은 안 보이거나 다른 물이 두 배 넘게 넓어질 때만 바꾸고, 보이는 채로 바꿀 때는 반사를 지웠다가 다시 띄운다. */
    settle(now) {
      const step = before === undefined ? 0 : Math.min(.1, now - before) / fade;
      before = now;
      choice.changed = false;
      if (!count) return false;
      let best = 0, held = choice.level === undefined ? -1 : slot(choice.level);
      for (let i = 1; i < count; i++) if (sizes[i] > sizes[best]) best = i;
      const leaving = held >= 0 && held !== best && sizes[best] > sizes[held] * clearly;
      if (held < 0) choice.strength = 1;
      else choice.strength = Math.max(0, Math.min(1, choice.strength + (leaving ? -step : step)));
      if (held < 0 || leaving && !choice.strength) { held = best; choice.changed = true; }
      choice.level = levels[held];
      choice.away = nearest[held];
      return true;
    },
  };
  return choice;
}
