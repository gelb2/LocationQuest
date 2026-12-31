// 정본: [목적지와 경유지](../../../../design/BATTLE-CANON.md#목적지와-경유지)
// 큰 지도가 보는 곳: 자리, 배율, 화면 크기와 한 번 그려 두고 쓰는 도시 배경.
import { fitMap } from '../navigation-map-places.js';
import { cityBackground, ground } from './strokes.js';

/** 낮은 화면에서 갈 곳의 왼쪽과 오른쪽, 위, 아래에 남기는 자리(px). 위에는 번호와 이름이 들어간다. */
const tight = [26, 44, 16];

/** `x`, `z` 는 화면 왼쪽 위의 세계 좌표(m), `scale` 은 1m의 화면 px이다. */
export function mapView(canvas, nav, p) {
  canvas.width = canvas.height = 0;
  const backdrop = new OffscreenCanvas(0, 0), under = backdrop.getContext('2d');
  let raster, roads, scale = 1, fit = 1, x = 0, z = 0, width = 1, height = 1, ratio = 1;
  let backgroundX, backgroundZ, backgroundScale, compact = false;
  return {
    get x() { return x; }, get z() { return z; }, get scale() { return scale; }, get width() { return width; }, get height() { return height; },
    get zoom() { return scale / fit; },
    get ready() { return Boolean(raster); },
    /** 휴대폰처럼 낮아 단추를 지도 옆에 둔 화면. */
    get compact() { return compact; },
    city(map) { raster = map; backgroundScale = undefined; },
    roads(paths) { roads = paths; backgroundScale = undefined; },
    resize(beside) {
      compact = beside;
      width = canvas.clientWidth; height = canvas.clientHeight; ratio = Math.min(2, devicePixelRatio);
      const pixels = Math.floor(width * ratio), lines = Math.floor(height * ratio);
      if (pixels === canvas.width && lines === canvas.height && pixels === backdrop.width && lines === backdrop.height) return;
      backdrop.width = canvas.width = pixels; backdrop.height = canvas.height = lines;
      backgroundScale = undefined;
    },
    /** 전차와 갈 곳이 모두 들어오게 맞춘다. */
    centre(goal, stops) {
      let a, b;
      [fit, scale, a, b] = fitMap(raster.bounds, nav.grid, width, height, p, goal, stops, compact ? tight : undefined);
      x = a - width / (2 * scale); z = b - height / (2 * scale);
    },
    /** 화면의 (a, b)를 붙잡은 채 키우거나 줄인다. */
    zoomAt(factor, a, b) {
      const next = Math.min(fit * 30, Math.max(fit * .8, scale * factor));
      x += a * (1 / scale - 1 / next); z += b * (1 / scale - 1 / next); scale = next;
    },
    /** 손가락 여럿이 함께 밀면 저마다 제 몫만 민다. */
    pan(dx, dy, fingers) { x -= dx / (scale * fingers); z -= dy / (scale * fingers); },
    background(ctx) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      if (x !== backgroundX || z !== backgroundZ || scale !== backgroundScale) {
        backgroundX = x; backgroundZ = z; backgroundScale = scale;
        under.setTransform(ratio, 0, 0, ratio, 0, 0);
        under.fillStyle = ground; under.fillRect(0, 0, width, height);
        cityBackground(under, raster, nav.grid, x, z, scale, true);
        if (roads) {
          under.setTransform(ratio * scale, 0, 0, ratio * scale, -x * scale * ratio, -z * scale * ratio);
          under.lineWidth = Math.min(1.6, .55 + scale / fit * .55) / scale;
          under.strokeStyle = '#8fa3a0'; under.lineJoin = under.lineCap = 'round'; under.stroke(roads);
        }
      }
      ctx.drawImage(backdrop, 0, 0, width, height);
    },
    release() {
      raster = backgroundScale = undefined;
      backdrop.width = backdrop.height = 0;
      canvas.width = canvas.height = 0;
    },
  };
}
