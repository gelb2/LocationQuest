// 정본: [남산 운동장](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산-운동장)
import * as THREE from 'three';
import { fitted } from '../pictures/fitted.js';
import { sizes } from './picture-size.js';
import { makeCanvas } from '../mapped/canvas.js';
import { frameOf } from '../mapped/frame.js';
import { plainLand } from './plain-land.js';

// sport and surface from seoul-261211.osm.pbf. Keep the actual outlines in the tile.
const sports = new Map([
  ['osm/way/364000308:0', 'grass'],
  ['osm/way/364000309:0', 'sand'],
  ['osm/way/364000310:0', 'tennis'],
  ['osm/way/364000312:0', 'basketball'],
  ['osm/way/985859844:0', 'basketball'],
]);

export const namsanFields = green => green.filter(item => item.role === 'pitch' && sports.has(item.id));

function mark(ctx, sport, a, b) {
  const football = sport === 'grass' || sport === 'sand';
  const tennis = sport === 'tennis';
  const x = Math.min(a - 1, tennis ? 11.89 : football ? 52.5 : 14);
  const y = Math.min(b - .8, tennis ? 5.49 : football ? 34 : 7.5);
  ctx.fillStyle = tennis ? '#427fa0' : '#539096';
  if (!football) ctx.fillRect(-x, -y, 2 * x, 2 * y);
  ctx.lineWidth = .16;
  ctx.strokeStyle = '#fbf6df';
  ctx.beginPath();
  ctx.rect(-x, -y, 2 * x, 2 * y);
  ctx.moveTo(0, -y);
  ctx.lineTo(0, y);
  if (tennis) {
    ctx.rect(-x, -4.11, 2 * x, 8.22);
    ctx.rect(-6.4, -4.11, 12.8, 8.22);
    ctx.moveTo(-6.4, 0);
    ctx.lineTo(6.4, 0);
  } else {
    const radius = football ? Math.min(y * .3, 9.15) : 1.8;
    ctx.moveTo(radius, 0);
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    for (const side of [-1, 1]) {
      const width = football ? Math.min(y * .67, 20.16) : 2.45;
      const depth = football ? Math.min(x * .33, 16.5) : 5.8;
      ctx.rect(side * x, -width, -side * depth, width * 2);
      if (football) ctx.rect(side * x, -width * .45, -side * depth / 3, width * .9);
      else {
        const center = side * (x - depth);
        ctx.moveTo(center + radius, 0);
        ctx.arc(center, 0, radius, 0, 2 * Math.PI);
      }
    }
  }
  ctx.stroke();
}

function paint(ctx, { ring, id }) {
  const sport = sports.get(id);
  const { x, z, long, wide, u } = frameOf(ring);
  ctx.save();
  ctx.beginPath();
  for (const point of ring) ctx.lineTo(...point);
  ctx.clip();
  ctx.translate(x, z);
  ctx.rotate(Math.atan2(u[1], u[0]));
  ctx.fillStyle = { grass: '#348941aa', sand: '#d6b37de0', tennis: '#529879', basketball: '#b96e52' }[sport];
  ctx.fillRect(-long, -wide, long * 2, wide * 2);
  if (sport === 'grass') {
    ctx.fillStyle = '#67ab4c75';
    for (let i = 0; i < 14; i += 2) ctx.fillRect((i - 7) * long / 7, -wide, long / 7, 2 * wide);
  }
  // A double-length basketball enclosure fits two games side by side.
  const count = sport === 'basketball' && long > 30 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    ctx.save();
    ctx.translate((2 * i + 1 - count) * long / count, 0);
    mark(ctx, sport, long / count, wide);
    ctx.restore();
  }
  ctx.restore();
}

// Reuse the ground's exact triangles, including its locally refined slopes.
export function fieldGeometry(ground, left, top, span) {
  const positions = ground.attributes.position.array, indices = ground.index.array;
  const end = Math.min(indices.length, ground.drawRange.count);
  const points = [], uv = [];
  for (let i = 0; i < end; i += 3) {
    const a = indices[i] * 3, b = indices[i + 1] * 3, c = indices[i + 2] * 3;
    if (Math.max(positions[a], positions[b], positions[c]) < left ||
        Math.min(positions[a], positions[b], positions[c]) > left + span ||
        Math.max(positions[a+2], positions[b+2], positions[c+2]) < top ||
        Math.min(positions[a+2], positions[b+2], positions[c+2]) > top + span) continue;
    for (const j of [a, b, c]) {
      points.push(positions[j], positions[j + 1], positions[j + 2]);
      uv.push((positions[j] - left) / span, 1 - (positions[j + 2] - top) / span);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  return geometry;
}

export const fieldPaint = map => plainLand(new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, alphaTest: .02, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));

export function fieldMesh(ground, fields) {
  const points = fields.flatMap(field => field.ring);
  const xs = points.map(p => p[0]), zs = points.map(p => p[1]);
  const left = Math.min(...xs) - 2, top = Math.min(...zs) - 2;
  const span = Math.max(Math.max(...xs) - left, Math.max(...zs) - top) + 2;
  const canvas = makeCanvas(1024, 1024), ctx = canvas.getContext('2d');
  ctx.scale(canvas.width / span, canvas.height / span);
  ctx.translate(-left, -top);
  for (const field of fields) paint(ctx, field);
  const map = new THREE.CanvasTexture(fitted(canvas, canvas.width * sizes.print));
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(fieldGeometry(ground, left, top, span), fieldPaint(map));
  mesh.receiveShadow = mesh.userData.ringed = true;
  return mesh;
}
