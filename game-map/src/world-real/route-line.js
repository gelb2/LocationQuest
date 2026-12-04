import * as THREE from 'three';
import { roadLift } from '../mapped/bridge-approach.js';
import { containsPoint } from '../mapped/polygon-coverage.js';

/** The walk to a place, laid on the streets. Where a building hides it, a faint copy shows through. */
export function makeRouteLine(scene, data, roadAt) {
  const geometry = new THREE.BufferGeometry(), group = new THREE.Group();
  const layer = options => new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, toneMapped: false, ...options }));
  const behind = layer({ transparent: true, opacity: .34, depthFunc: THREE.GreaterDepth, depthWrite: false });
  behind.renderOrder = 4;
  group.add(layer(), behind);
  group.visible = false;
  for (const mesh of group.children) mesh.frustumCulled = false;
  scene.add(group);
  const height = (x, z) => {
    const deck = data.mobility.bridges.find(bridge => containsPoint(bridge, [x, z]));
    return (deck ? Math.max(deck.deckY, roadAt(x, z) + roadLift) : roadAt(x, z) + roadLift) + .3;
  };
  let shown, scale = 1;
  const line = {
    /** The whole-map view needs a wider line to stay readable. */
    follow(camera) {
      const wanted = camera.isPerspectiveCamera ? 1 : camera.zoom < 2 ? 4.2 : 2.4;
      if (wanted === scale) return;
      scale = wanted;
      line.show(shown);
    },
    show(points) {
      shown = points;
      group.visible = Boolean(points?.length > 1);
      if (!group.visible) return;
      const vertices = [], colors = [], even = [];
      for (let i = 1; i < points.length; i++) {
        const [a, b] = [points[i - 1], points[i]], steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
        for (let step = i === 1 ? 0 : 1; step <= steps; step++) even.push([a[0] + (b[0] - a[0]) * step / steps, a[1] + (b[1] - a[1]) * step / steps]);
      }
      for (const [half, lift, color] of [[1.75, 0, new THREE.Color('#172c31')], [1.25, .06, new THREE.Color('#fac84d')]]) {
        const edges = even.map(([x, z], i) => {
          const before = even[Math.max(0, i - 1)], after = even[Math.min(even.length - 1, i + 1)], length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
          const nx = (after[1] - before[1]) / length * half * scale, nz = -(after[0] - before[0]) / length * half * scale, y = height(x, z) + lift;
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
