// 정본: [서울 4성급 호텔 모형](../../../../../../design/landmarks/HOTEL4-CANON.md#치수와-사진)
import { Color } from 'three';
import { Mason } from '../mason.js';

// 줄눈을 따로 세운 금속판은 무늬를 덧씌우지 않고 창틀과 같은 부품 메시에 모은다.
export class PanelMason extends Mason {
  panels = [];

  panel(color, rough = .29, metal = .36) {
    const panel = { color, tint: new Color(color).toArray(), rough, metal, triangles: [] };
    this.panels.push(panel);
    return panel;
  }

  poly(points, finish, hint, opts) {
    if (!finish.triangles) return super.poly(points, finish, hint, opts);
    // 벽의 바깥쪽으로 법선을 맞춘 뒤 조각 좌표로 회전한다.
    const [o, a, b] = points;
    const [x, y, z] = a.map((v, i) => v - o[i]), [u, v, w] = b.map((s, i) => s - o[i]);
    const back = hint && (y * w - z * v) * hint[0] + (z * u - x * w) * hint[1] + (x * v - y * u) * hint[2] < 0;
    const p = (back ? points.toReversed() : points).map(point => this.place(point));
    for (let i = 2; i < p.length; i++) finish.triangles.push(...p[0], ...p[i - 1], ...p[i]);
  }

  build(name) {
    for (const panel of this.panels) {
      if (panel.triangles.length) this.parts.flat(panel.triangles, panel.color, panel);
    }
    return super.build(name);
  }
}
