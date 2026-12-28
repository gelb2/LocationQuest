// 정본: [2D와 3D 동시 개발](../../../design/GRAPHICS-RENDERING-CANON.md#2d와-3d-동시-개발)
// 3D의 지붕 삼각형을 현재 그림의 화소에 투영한다. 그리기 작업자에서만 읽는다.
import { gable, tiledRoof } from '../mapped/roof-forms.js';
import { facingOut, roofTone } from '../world-real/buildings.js';
import { drawRoof, riseOf } from '../world-real/factory/roof-shapes.js';
import { GeometryBatch } from '../world-real/geometry.js';
import { drawGable } from '../world-real/residential-roofs.js';
import { fill } from './raster.js';
import { inkFor, toneOf } from './solid-picture.js';

/** 설정이 정한 모양이 먼저다. 실측한 꼭대기는 지붕을 얹어도 더 높아지지 않는다. */
export function roofShape(item) {
  const settings = item.settings?.roof, shape = settings?.shape;
  if (shape) {
    if (shape === 'flat') return;
    return { shape, rise: settings.riseM ?? riseOf(shape, item), wall: item.heightM };
  }
  const ridge = (!item.vworldTop || item.roof === 'pitched') && gable(item);
  const tiled = !ridge && tiledRoof(item);
  if (!ridge && !tiled) return;
  const pitch = ridge?.rise ?? tiled[0].rise, rise = item.vworldTop ? Math.min(pitch, item.heightM * .14) : pitch;
  return { shape: ridge ? 'gable' : 'hip', rise, ridge, wall: item.heightM - (item.vworldTop ? rise : 0) };
}

/** 3D의 평면 자르기와 곡면 쪼개기를 쓰되 도형을 쌓지 않고 삼각형마다 바로 칠한다. */
export function slopes(sheet, item, roof, look) {
  const hex = roofTone(item), color = inkFor([1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255));
  const point = ([x, y, z]) => sheet.project(x, z, y);
  const surface = (ink, tint) => ({
    floor: GeometryBatch.prototype.floor,
    triangle(a, b, c) {
      const p = point(a), q = point(b), r = point(c);
      const u = q[0] - p[0], v = q[1] - p[1], w = r[0] - p[0], t = r[1] - p[1], area = u * t - v * w;
      if (Math.abs(area) < 1e-9) return;
      const dx = ((b[1] - a[1]) * t - (c[1] - a[1]) * v) / area;
      const dy = ((c[1] - a[1]) * u - (b[1] - a[1]) * w) / area;
      const tone = toneOf(a, b, c) + tint;
      fill([[p, q, r, p]], sheet.width, sheet.height, (row, from, to) => {
        for (let col = from; col < to; col++) {
          const y = a[1] + (col + .5 - p[0]) * dx + (row + .5 - p[1]) * dy;
          const [x, z] = sheet.plan(col, row, y);
          sheet.put(col, row, y, ink, tone + ((z & 1) ? .35 : -.35) - (sheet.shadedAt(x, z, y) ? 3.4 : 0));
        }
      });
    },
  });
  const tiles = surface(color.ink, color.tone), ends = surface(look.wall, 0);
  if (roof.ridge) drawGable({ ...item, heightM: roof.wall }, { ...roof.ridge, rise: roof.rise }, tiles, ends);
  else drawRoof(roof.shape, facingOut(item), item.baseY + roof.wall, roof.rise, { tiles, ends, flatBatch: tiles });
}
