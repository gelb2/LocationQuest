// 정본: [강의 거울](../../../design/RENDERING-STRATEGY-CANON.md)
// 거울은 한 장에 하나다. 강은 도시의 강 높이에, 하천은 제 골짜기 바닥에 놓여 높이가 다르므로 화면에 보이는 물에 맞춰 놓는다.
export const mirrorBand = .8; // 수면 셰이더가 반사를 온전히 쓰는 높이 차이(m)
/** 하천이 강보다 이만큼 넓게 보여야 거울을 하천으로 옮기고, `back`배 아래로 좁아지면 강으로 돌려준다. */
const over = 4, back = 2, fade = .3, settling = .25, jump = 2;

/** 한 프레임에 `begin()`, 시야에 든 물 칸마다 `river(away, area)`나 `stream(away, area, level, range)`, 끝으로 `settle(now, riverShown, streamShown, focus)`를 부른다. `focus`는 시선이 닿는 곳의 수면 높이가 있을 때만 준다. */
export function mirrorChoice() {
  let before, sum = 0, weight = 0, most = 0, surface = 0;
  const wide = { river: 0, stream: 0 };
  /** 비스듬히 보는 수면은 거리의 세제곱에 반비례해 작아진다. */
  const sizeOf = (area, away) => area / (away + 30) ** 3;
  const choice = {
    /** 거울을 하천에 놓는지, 그 하천의 수면, 물까지의 거리(m), 반사를 섞는 정도(0~1), 이번에 옮겼는지. */
    onStream: false, level: 0, riverAway: Infinity, streamAway: Infinity, strength: 1, moved: false,
    begin() { wide.river = wide.stream = sum = weight = most = 0; choice.riverAway = choice.streamAway = Infinity; },
    river(away, area) { wide.river += sizeOf(area, away); choice.riverAway = Math.min(choice.riverAway, away); },
    stream(away, area, level, range = 0) {
      const size = sizeOf(area, away);
      wide.stream += size;
      // 홍제천처럼 평평한 물과 경사진 물가가 한 칸에 들면 높이 편차가 큰 쪽의 무게를 줄인다.
      const share = size * (mirrorBand / Math.max(mirrorBand, range)) ** 2;
      weight += share;
      sum += share * level;
      if (share > most || share === most && level > surface) { most = share; surface = level; }
      choice.streamAway = Math.min(choice.streamAway, away);
    },
    /** 보이는 물이 없으면 false. 보이는 채로 다른 물로 옮길 때는 반사를 지웠다가 다시 띄운다. */
    settle(now, riverShown, streamShown, focus) {
      const passed = before === undefined ? 0 : Math.max(0, Math.min(.1, now - before)), river = riverShown ? wide.river : 0, stream = streamShown ? wide.stream : 0;
      before = now;
      choice.moved = false;
      if (!river && !stream) return false;
      const target = stream > river * (choice.onStream ? back : over), here = choice.onStream ? stream : river;
      if (target !== choice.onStream) {
        choice.strength = here ? Math.max(0, choice.strength - passed / fade) : 0;
        if (!choice.strength) {
          choice.onStream = target;
          choice.moved = true;
          // 보이던 물이 없었으면 지울 반사도 없다.
          if (!here) choice.strength = 1;
        }
      } else choice.strength = Math.min(1, choice.strength + passed / fade);
      if (choice.onStream && stream) {
        // 두 물길 사이의 빈 높이에 거울을 놓으면 양쪽 다 하늘만 비친다.
        const mean = sum / weight, level = focus ?? (Math.abs(mean - surface) > mirrorBand ? surface : mean);
        choice.level = choice.moved || Math.abs(level - choice.level) > jump ? level : choice.level + (level - choice.level) * (1 - Math.exp(-passed / settling));
      }
      return true;
    },
  };
  return choice;
}
