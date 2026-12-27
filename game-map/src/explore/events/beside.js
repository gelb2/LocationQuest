// 정본: [지도의 서울 행사](../../../../design/UI-CANON.md#지도의-서울-행사)
/** 화면에서 가로 `right`, 세로 `down` 픽셀만큼 보이는 것을 옮길 때 카메라가 땅 위에서 갈 거리(m). `scale`은 1m의 픽셀이다. */
export function groundMove([x, y, z], [right, down], scale) {
  const flat = Math.hypot(x, z) || 1, side = [z / flat, -x / flat], back = [x / flat, z / flat], tilt = Math.max(.2, y / Math.hypot(x, y, z));
  const across = -right / scale, away = -down / scale / tilt;
  return [side[0] * across + back[0] * away, side[1] * across + back[1] * away];
}

/** 목록이 가리지 않는 넓은 쪽의 가운데. 목록이 화면을 거의 덮거나 가운데 줄에 없으면 화면 가운데다. */
export function clearSpot(screen, panel) {
  const middle = [(screen.left + screen.right) / 2, (screen.top + screen.bottom) / 2];
  if (!panel?.width || panel.width > (screen.right - screen.left) * .7 || panel.top > middle[1] || panel.bottom < middle[1]) return middle;
  const left = panel.left - screen.left, right = screen.right - panel.right;
  return [right >= left ? (panel.right + screen.right) / 2 : (screen.left + panel.left) / 2, middle[1]];
}

/**
 * 고른 표식을 목록 옆 빈 곳에 놓는다. 늦게 선 땅 때문에 표식이 움직이면 몇 초 동안 다시 맞추고, 사람이 지도를 움직이면 그만둔다.
 * `view`와 `restore`는 카메라, `seen()`은 표식의 자리(없으면 비움), `wanted()`는 놓을 자리, `drawn()`은 다음 그림을 기다리는 일이다.
 */
export async function placeBeside({ view, restore, seen, wanted, drawn, pause, signal, tries = 12 }) {
  const probe = 20, near = 6;
  let scale;
  const at = () => view().target.join(), move = ([dx, dz]) => { const now = view(); restore({ ...now, target: [now.target[0] + dx, now.target[1], now.target[2] + dz] }); return at(); };
  let left = at();
  for (let turn = 0; turn < tries; turn++) {
    await (turn < 3 ? drawn() : pause());
    if (signal.aborted || at() !== left) return;
    const before = seen(), spot = wanted();
    if (!before || Math.hypot(spot[0] - before[0], spot[1] - before[1]) < near) continue;
    if (!scale) {
      left = move(groundMove(view().offset, [probe, 0], 1)); await drawn();
      const after = seen();
      if (signal.aborted || at() !== left || !after || Math.abs(after[0] - before[0]) < .5) return;
      scale = Math.abs(after[0] - before[0]) / probe;
      left = move(groundMove(view().offset, [spot[0] - after[0], spot[1] - after[1]], scale));
    } else left = move(groundMove(view().offset, [spot[0] - before[0], spot[1] - before[1]], scale));
  }
}
