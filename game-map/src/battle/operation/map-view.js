// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 서울 작전 지도의 그림과 자리. 손짓은 gestures.js, 장소 단추는 pins.js 가 맡는다.
import { mapDongLabels } from '../navigation-map-labels.js';
import { fitMap } from '../navigation-map-places.js';

/** `route()` 는 그릴 길과 출발점의 자리, `over` 는 이름이 피할 지도 위의 요소, `drawn(place, onMap, size)` 는 지도를 그린 뒤 그 위에 지름 `size` 의 단추를 놓는 일이다. */
export function operationMap({ canvas, raster, places, presets, visited, route, over, drawn }) {
  const ctx = canvas.getContext('2d');
  const desktop = matchMedia('(min-width: 970px) and (min-height: 600px) and (pointer: fine)');
  const labels = mapDongLabels(ctx, places, presets, visited);
  let desktopLabels;
  let fit = 1, scale = 1, x = 0, z = 0, width = 0, height = 0, covered = [];
  const onMap = ([a, b]) => [(a - x) * scale, (b - z) * scale];
  function placeElement(element, at) {
    const [a, b] = onMap(at);
    element.style.left = a + 'px'; element.style.top = b + 'px';
    element.hidden = a < 0 || a > width || b < 0 || b > height;
  }
  /** 점의 지름. 가장 가까운 두 점이 겹치지 않게 18px에서 9px까지 줄인다. */
  function pinSize() {
    let near = Infinity;
    for (const [i, { at }] of presets.entries()) for (const other of presets.slice(i + 1)) near = Math.min(near, Math.hypot(at[0] - other.at[0], at[1] - other.at[1]));
    return Math.max(9, Math.min(18, Math.floor(near * scale) - 1));
  }
  function measureOver() {
    covered = over.map(({ offsetLeft: left, offsetTop: top, offsetWidth, offsetHeight }) => ({ left: left - 3, top: top - 3, right: left + offsetWidth + 3, bottom: top + offsetHeight + 3 }));
  }
  function paint() {
    if (!raster || !width || !height) return;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    ctx.fillStyle = '#141d1b'; ctx.fillRect(0, 0, width, height);
    const [a, b, c, d] = raster.bounds, [left, top] = onMap([a, b]);
    ctx.drawImage(raster.large, left, top, (c - a) * scale, (d - b) * scale);
    const { paths, from } = route(), size = pinSize();
    if (paths?.length) {
      ctx.beginPath(); ctx.strokeStyle = '#ffae67'; ctx.lineWidth = 2.5;
      ctx.moveTo(...onMap(from));
      for (const leg of paths) for (const [a, b] of leg) ctx.lineTo((a - x) * scale, (b - z) * scale);
      ctx.stroke();
    }
    // 이름은 길 위에 적고, 점과 출발점 표식을 피한다.
    const names = desktop.matches ? desktopLabels ??= mapDongLabels(ctx, places, presets, visited, true) : labels;
    names.draw(x, z, scale, width, height, -1, -1, Math.max(1.2, scale / fit), size, from, covered);
    drawn(placeElement, onMap, size);
  }
  return {
    paint,
    /** 지도 위의 작전 기록이 길어지거나 짧아지면 이름을 다시 놓는다. */
    coverChanged() { if (width) { measureOver(); paint(); } },
    resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const pixels = Math.round(w * devicePixelRatio), lines = Math.round(h * devicePixelRatio);
      if (width === w && height === h && canvas.width === pixels && canvas.height === lines) return;
      width = w; height = h;
      canvas.width = pixels; canvas.height = lines;
      measureOver();
      let a, b;
      [fit, scale, a, b] = fitMap(raster.bounds, [0, 0], width, height, {}, undefined);
      // 휴대폰처럼 좁아 점이 서로 겹치면 모든 장소와 출발점이 차는 범위로 연다. 가장자리에는 이름이 들어갈 자리를 둔다.
      if (pinSize() < 18) {
        const stops = [...presets.map(({ at }) => at), route().from], xs = stops.map(at => at[0]), zs = stops.map(at => at[1]);
        const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...zs), bottom = Math.max(...zs);
        scale = Math.max(scale, Math.min((width - 130) / (right - left), (height - 64) / (bottom - top)));
        a = (left + right) / 2; b = (top + bottom) / 2 - 6 / scale;
      }
      x = a - width / (2 * scale); z = b - height / (2 * scale);
      paint();
    },
    zoom(amount, a = width / 2, b = height / 2) {
      const next = Math.max(fit * .9, Math.min(fit * 12, scale * amount));
      x += a * (1 / scale - 1 / next); z += b * (1 / scale - 1 / next); scale = next;
      paint();
    },
    move(dx, dy) { x -= dx / scale; z -= dy / scale; paint(); },
    /** 화면의 한 점이 가리키는 땅. 지도 밖이면 비어 있다. */
    ground(a, b) {
      const at = [x + a / scale, z + b / scale], [left, top, right, bottom] = raster.bounds;
      return at[0] < left || at[0] > right || at[1] < top || at[1] > bottom ? undefined : at;
    },
    checkSize() { if (!width || !height) throw new Error('작전 지도의 크기를 구할 수 없습니다.'); },
    checkPicture() {
      // 숨은 캔버스의 도로·지명 그리기가 첫 클릭까지 밀리지 않도록 여기서 첫 화소를 읽는다.
      if (!ctx.getImageData(0, 0, 1, 1).data[3]) throw new Error('작전 지도의 첫 그림을 그리지 못했습니다.');
    },
    dispose() { canvas.width = canvas.height = 0; },
  };
}
