import * as THREE from 'three';
import { containsPoint } from '../mapped/polygon-coverage.js';

const spacing = 1.15;
const tones = ['#93a650', '#849a48', '#a6b060', '#7a9144'].map(value => new THREE.Color(value));
// Uncut grass on banks and fields is darker and greener than a mown lawn.
const rough = ['#5f7f30', '#56762b', '#6c8a37', '#4c6a26'].map(value => new THREE.Color(value));

function tuft() {
  const vertices = [], normals = [], shades = [];
  for (let blade = 0; blade < 11; blade++) {
    const angle = blade * 2.39996, reach = .10 + (blade % 4) * .13;
    const x = Math.cos(angle), z = Math.sin(angle);
    const height = .20 + (blade % 5) * .055, width = .026;
    const left = [x * reach - z * width, 0, z * reach + x * width], right = [x * reach + z * width, 0, z * reach - x * width];
    const tip = [x * (reach + .12), height, z * (reach + .12)];
    // Both windings share the upward normal, so the back of a blade is lit like the lawn.
    vertices.push(...left, ...right, ...tip, ...right, ...left, ...tip);
    for (let corner = 0; corner < 6; corner++) normals.push(x * .16, 1, z * .16);
    for (let side = 0; side < 2; side++) shades.push(.74, .74, .74, .74, .74, .74, 1.22, 1.22, 1.22);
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
export function makeGroundCover(data, ground, paved = []) {
  const radius = 58;
  const capacity = Math.ceil(Math.PI * (radius / spacing) ** 2 * 1.03);
  const mesh = new THREE.InstancedMesh(tuft(), new THREE.MeshLambertMaterial({ vertexColors: true }), capacity);
  mesh.name = 'Close grass';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.count = 0;
  const boxed = shape => {
    const xs = shape.ring.map(point => point[0]), zs = shape.ring.map(point => point[1]);
    return { shape, west: Math.min(...xs), east: Math.max(...xs), north: Math.min(...zs), south: Math.max(...zs) };
  };
  const lawns = data.surface.green.filter(shape => shape.role !== 'wood').map(boxed);
  // The river zone outside the water is the grassy bank and floodplain the city's river map draws. Its grass is left to grow.
  const wilds = (data.surface.riverZone ?? []).map(boxed);
  const paths = [...data.mobility.roads, ...data.mobility.bikePaths, ...data.mobility.bridges, ...data.structures.buildings, ...data.surface.water,
    ...(data.street?.roadSurfaces ?? []), ...(data.street?.parkingLots ?? []), ...paved].map(boxed);
  const grass = grassCover(data.elevation.cover);
  const inside = ({ shape, west, east, north, south }, x, z) =>
    x >= west && x <= east && z >= north && z <= south && containsPoint(shape, [x, z]);
  const reach = ({ west, east, north, south }, x, z) => west < x + radius && east > x - radius && north < z + radius && south > z - radius;
  const anchor = new THREE.Vector2(Infinity, Infinity), forward = new THREE.Vector3();
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  const place = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color();

  return {
    mesh,
    update(camera) {
      mesh.visible = camera.isPerspectiveCamera;
      if (!mesh.visible) return;
      camera.getWorldDirection(forward).setY(0).normalize();
      const cx = camera.position.x + forward.x * radius * .8, cz = camera.position.z + forward.z * radius * .8;
      if (Math.hypot(cx - anchor.x, cz - anchor.y) < 7) return;
      anchor.set(cx, cz);
      const nearLawns = lawns.filter(box => reach(box, cx, cz)), nearWilds = wilds.filter(box => reach(box, cx, cz)), nearPaths = paths.filter(box => reach(box, cx, cz));
      let count = 0;
      const cells = Math.ceil(radius / spacing), column = Math.round(cx / spacing), row = Math.round(cz / spacing);
      for (let i = -cells; i <= cells; i++) for (let j = -cells; j <= cells; j++) {
        if (i * i + j * j > cells * cells || count >= capacity) continue;
        const a = scatter(column + i, row + j), b = scatter(row + j, column + i);
        const x = (column + i + a - .5) * spacing, z = (row + j + b - .5) * spacing;
        const lawn = nearLawns.some(box => inside(box, x, z)), wild = !lawn && (grass(x, z) || nearWilds.some(box => inside(box, x, z)));
        if (!lawn && !wild || nearPaths.some(box => inside(box, x, z))) continue;
        const edge = 1 - Math.hypot(x - cx, z - cz) / radius;
        if (edge < b * .62) continue;
        const scale = (.46 + a * .52) * Math.min(1, .35 + edge * 1.6), [wide, tall] = wild ? [2.3, 1.5] : [1.35, 1];
        turn.setFromAxisAngle(up, b * 6.283);
        matrix.compose(place.set(x, ground(x, z) - .02, z), turn, size.set(scale * wide, scale * tall, scale * wide));
        mesh.setMatrixAt(count, matrix);
        mesh.setColorAt(count, tint.copy((wild ? rough : tones)[Math.floor(a * 4)]).lerp((wild ? rough : tones)[Math.floor(b * 4)], .5));
        count++;
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}
