import * as THREE from 'three';
import { wayHeights } from '../mapped/road-height.js';

/** The walk to a place, laid on the streets. Where a building hides it, a faint copy shows through.
 * `surface.levels(x, z)` lists the surfaces at a point, so the line passes under a bridge on the street below. */
export function makeRouteLine(scene, surface) {
  const geometry = new THREE.BufferGeometry(), group = new THREE.Group();
  const layer = options => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false, ...options }));
  const behind = layer({ transparent: true, opacity: .34, depthFunc: THREE.GreaterDepth, depthWrite: false });
  behind.renderOrder = 4;
  // 길이 정해지기 전에 엮는 셰이더도 길을 그릴 때와 같아야 한다.
  for (const name of ['position', 'color']) geometry.setAttribute(name, new THREE.Float32BufferAttribute(new Float32Array(9), 3));
  group.add(layer(), behind);
  group.visible = false;
  for (const mesh of group.children) mesh.frustumCulled = false;
  scene.add(group);
  let shown, scale = 1, on = true;
  const see = () => { group.visible = on && shown?.length > 1; };
  const line = {
    /** The whole-map view needs a wider line to stay readable. */
    follow(camera) {
      const wanted = camera.isPerspectiveCamera ? 1 : camera.zoom < 2 ? 4.2 : 2.4;
      if (wanted === scale) return;
      scale = wanted;
      line.show(shown);
    },
    /** 전투와 첫 화면의 비행에서는 끈다. 그동안 바뀐 길은 다시 켤 때 보인다. */
    draw(next) { on = next; see(); },
    show(points) {
      shown = points;
      see();
      if (!(points?.length > 1)) return;
      const vertices = [], colors = [], even = [];
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]], steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
        for (let step = i === 1 ? 0 : 1; step <= steps; step++) even.push([a[0] + (b[0] - a[0]) * step / steps, a[1] + (b[1] - a[1]) * step / steps]);
      }
      const heights = wayHeights(even, surface.levels);
      for (const [half, lift, color] of [[1.75, 0, new THREE.Color('#172c31')], [1.25, .06, new THREE.Color('#fac84d')]]) {
        const edges = even.map(([x, z], i) => {
          const before = even[Math.max(0, i - 1)], after = even[Math.min(even.length - 1, i + 1)], length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
          const nx = (after[1] - before[1]) / length * half * scale, nz = -(after[0] - before[0]) / length * half * scale, y = heights[i] + .3 + lift;
          return [[x + nx, y, z + nz], [x - nx, y, z - nz]];
        });
        for (let i = 1; i < edges.length; i++) {
          const [a, b] = edges[i - 1], [c, d] = edges[i];
          vertices.push(...a, ...c, ...b, ...b, ...c, ...d);
          for (let corner = 0; corner < 6; corner++) colors.push(color.r, color.g, color.b);
        }
      }
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    },
    dispose() {
      geometry.dispose();
      for (const mesh of group.children) mesh.material.dispose();
      group.removeFromParent();
    },
  };
  return line;
}
