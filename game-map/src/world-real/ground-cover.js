import * as THREE from 'three';
import { containsAt } from '../mapped/polygon-coverage.js';
import { recordsOf } from '../mapped/street-records-of.js';
import { onBallast, railPieceSteps } from '../mapped/rail-lines.js';
import { drain } from './steps.js';

// Tufts stand closer within `closeRadius` of the camera, where single blades can be made out.
const spacing = 1.25, closeSpacing = .72, closeRadius = 24;
const tones = ['#93a650', '#849a48', '#a6b060', '#7a9144'].map(value => new THREE.Color(value));
// Uncut grass on banks and fields is darker and greener than a mown lawn.
const rough = ['#5f7f30', '#56762b', '#6c8a37', '#4c6a26'].map(value => new THREE.Color(value));
// A tuft in six is partly dry.
const straw = ['#8f8a4a', '#7d7a3e'].map(value => new THREE.Color(value));

function tuft() {
  const vertices = [], normals = [], shades = [];
  // Blades rise from a clump; the inner ones stand taller. Their feet are in the shade of the others.
  for (let blade = 0; blade < 14; blade++) {
    const angle = blade * 2.39996, reach = .03 + (blade % 5) * .07;
    const x = Math.cos(angle), z = Math.sin(angle);
    const height = .34 - (blade % 5) * .04 + (blade % 3) * .03, width = .022, lean = .05 + (blade % 4) * .045;
    const left = [x * reach - z * width, 0, z * reach + x * width], right = [x * reach + z * width, 0, z * reach - x * width];
    const tip = [x * (reach + lean), height, z * (reach + lean)];
    // Both windings share the upward normal, so the back of a blade is lit like the lawn.
    vertices.push(...left, ...right, ...tip, ...right, ...left, ...tip);
    for (let corner = 0; corner < 6; corner++) normals.push(x * .16, 1, z * .16);
    for (let side = 0; side < 2; side++) shades.push(.30, .30, .30, .30, .30, .30, 1.10, 1.10, 1.10);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  return geometry;
}

function scatter(x, z) {
  const value = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

// ESA WorldCover classes as the cover grid keeps them (class / 10 - 1): shrubs, grassland and herbaceous wetland, as on river banks.
const grassy = new Set(['1', '2', '8']);

/** Whether the satellite cover under a point is grass. */
function grassCover(cover) {
  if (!cover?.cells) return () => false;
  const { origin: [west, north], pitch, cols, rows, cells } = cover;
  return (x, z) => {
    const col = Math.round((x - west) / pitch), row = Math.round((z - north) / pitch);
    return col >= 0 && row >= 0 && col < cols && row < rows && grassy.has(cells[row * cols + col]);
  };
}

/** Grass around the close camera: on lawns, and where the satellite cover is grass. Instances move with the view, so the map keeps one small mesh. */
export const makeGroundCover = (...args) => drain(groundCoverSteps(...args));
/** 길과 건물의 테두리를 세는 일이 길어 600개마다 넘긴다. */
export function* groundCoverSteps(data, ground, paved = [], few) {
  const radius = 58;
  const capacity = Math.ceil(Math.PI * ((radius / spacing) ** 2 + (closeRadius / closeSpacing) ** 2) * 1.03);
  const mesh = new THREE.InstancedMesh(tuft(), new THREE.MeshLambertMaterial({ vertexColors: true }), capacity);
  mesh.name = 'Close grass';
  // 색 버퍼가 나중에 생기면 셰이더를 전투 도중에 다시 만든다.
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.count = 0;
  const boxed = shape => {
    let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (const [x, z] of shape.ring) { west = Math.min(west, x); east = Math.max(east, x); north = Math.min(north, z); south = Math.max(south, z); }
    return { shape, west, east, north, south };
  };
  const lawns = data.surface.green.filter(shape => shape.role !== 'wood').map(boxed);
  // The river zone outside the water is the grassy bank and floodplain the city's river map draws. Its grass is left to grow.
  const wilds = (data.surface.riverZone ?? []).map(boxed);
  yield;
  const paths = [];
  for (const shapes of [data.mobility.roads, data.mobility.bikePaths, data.mobility.bridges, data.structures.buildings, data.surface.water,
    data.street?.roadSurfaces ?? [], data.street?.parkingLots ?? [], paved]) for (const shape of shapes) if (paths.push(boxed(shape)) % 600 === 0) yield;
  yield;
  const rails = yield* railPieceSteps(recordsOf(data)), track = rails.pieces.length ? onBallast(rails) : () => false;
  const grass = grassCover(data.elevation.cover);
  const inside = ({ shape, west, east, north, south }, x, z) =>
    x >= west && x <= east && z >= north && z <= south && containsAt(shape, x, z);
  const within = (boxes, x, z) => { for (let i = 0; i < boxes.length; i++) if (inside(boxes[i], x, z)) return true; return false; };
  const reach = ({ west, east, north, south }, x, z) => west < x + radius && east > x - radius && north < z + radius && south > z - radius;
  const anchor = new THREE.Vector2(Infinity, Infinity), forward = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const place = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color();

  // 심을 자리(x, z, 두 난수)를 적는 배열. 풀을 다시 심을 때마다 같은 배열을 쓴다.
  let growing, spots = new Float64Array(4 * 1024);
  return {
    mesh,
    update(camera) {
      mesh.visible = camera.isPerspectiveCamera && !camera.userData.mapHigh;
      if (!mesh.visible) return;
      if (growing) { const until = performance.now() + few; let done; do ({ done } = growing.next()); while (!done && performance.now() < until); if (done) growing = undefined; return; }
      camera.getWorldDirection(forward).setY(0).normalize();
      const cx = camera.position.x + forward.x * radius * .8, cz = camera.position.z + forward.z * radius * .8;
      if (Math.hypot(cx - anchor.x, cz - anchor.y) < 7) return;
      anchor.set(cx, cz);
      growing = fill(camera, cx, cz);
      if (few) return;
      while (!growing.next().done);
      growing = undefined;
    },
  };
  /** 풀을 다시 심는다. 늘 움직이는 전투의 카메라는 `few` 밀리초씩 나눠 심고, 다 심은 뒤 한 번에 바꾼다. */
  function* fill(camera, cx, cz) {
      const nearLawns = lawns.filter(box => reach(box, cx, cz)), nearWilds = wilds.filter(box => reach(box, cx, cz)), nearPaths = paths.filter(box => reach(box, cx, cz));
      let count = 0;
      const { x: ex, z: ez } = camera.position;
      let filled = 0;
      for (const [step, middleX, middleZ, reach, close] of [[closeSpacing, ex, ez, closeRadius, true], [spacing, cx, cz, radius, false]]) {
        const cells = Math.ceil(reach / step), column = Math.round(middleX / step), row = Math.round(middleZ / step);
        for (let i = -cells; i <= cells; i++) { if (few && i % 4 === 0) yield; for (let j = -cells; j <= cells; j++) {
          const a = scatter(column + i + step, row + j), b = scatter(row + j, column + i + step);
          const x = (column + i + a - .5) * step, z = (row + j + b - .5) * step;
          if (Math.hypot(x - middleX, z - middleZ) < reach && (Math.hypot(x - ex, z - ez) < closeRadius) === close) {
            if (filled + 4 > spots.length) { const more = new Float64Array(spots.length * 2); more.set(spots); spots = more; }
            spots[filled++] = x; spots[filled++] = z; spots[filled++] = a; spots[filled++] = b;
          }
        } }
      }
      let looked = 0;
      for (let at = 0; at < filled; at += 4) {
        const x = spots[at], z = spots[at + 1], a = spots[at + 2], b = spots[at + 3];
        if (few && ++looked % 48 === 0) yield;
        if (count >= capacity) break;
        const lawn = within(nearLawns, x, z), wild = !lawn && (grass(x, z) || within(nearWilds, x, z));
        if (!lawn && !wild || track(x, z) || within(nearPaths, x, z)) continue;
        // Fewer and smaller tufts farther from the camera.
        const edge = 1 - Math.hypot(x - ex, z - ez) / (radius * 1.7);
        if (edge < b * .55) continue;
        const scale = (.46 + a * .52) * Math.min(1, .40 + edge * 1.2), wide = wild ? 2 : 1.35, tall = wild ? 1.45 : 1;
        turn.setFromAxisAngle(up, b * 6.283);
        matrix.compose(place.set(x, ground(x, z) - .02, z), turn, size.set(scale * wide, scale * tall, scale * wide));
        mesh.setMatrixAt(count, matrix);
        const own = wild ? rough : tones;
        tint.copy(own[Math.floor(a * 4)]).lerp(own[Math.floor(b * 4)], .5);
        if (Math.floor(a * 97) % 6 === 0) tint.lerp(straw[Math.floor(b * 2)], .65);
        mesh.setColorAt(count, tint);
        count++;
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor.needsUpdate = true;
  }
}
