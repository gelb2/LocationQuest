// 정본: [남산 공원](../../../design/landmarks/NAMSAN-SUMMIT-CANON.md#남산-공원)
import * as THREE from 'three';
import { areaIndex, boxOf } from '../mapped/area-index.js';
import { containsPoint } from '../mapped/polygon-coverage.js';
import { gardenPlot } from '../mapped/namsan-parks.js';
import { hashId } from '../mapped/spatial.js';
import { box } from './detail-range/boxes.js';
import { seasonUniform, onSeason } from './season.js';

// The source describes the plots. The size, spacing and colour of the bushes are display estimates.
export function shrubBeds(data) {
  const plots = data.surface.green.filter(area => ['azalea', 'hibiscus'].includes(gardenPlot(area)));
  if (!plots.length) return [];
  const blocked = areaIndex([...data.mobility.roads, ...data.mobility.bikePaths, ...data.street.roadSurfaces,
    ...data.street.parkingLots, ...data.structures.buildings, ...data.surface.water]);
  const clumps = [];
  for (const plot of plots) {
    const [west, north, east, south] = boxOf(plot, 0), kind = gardenPlot(plot);
    const stride = kind === 'azalea' ? 2.4 : 3;
    for (let u = west; u < east; u += stride) for (let v = north; v < south; v += stride) {
      const seed = hashId(plot.id + ':' + Math.round(u) + ':' + Math.round(v));
      const x = u + (seed % 101 - 50) / 90, z = v + ((seed >>> 8) % 101 - 50) / 90;
      // Leave breaks between the clumps and check the whole canopy at the edge of a path.
      if (Math.sin(x * .22) + Math.cos(z * .34) < -.65) continue;
      const open = (dx, dz) => containsPoint(plot, [x + dx, z + dz]) && !blocked(x + dx, z + dz);
      if (![-1.5, 0, 1.5].every(dx => [-1.5, 0, 1.5].every(dz => open(dx, dz)))) continue;
      clumps.push({ x, z, kind, seed });
    }
  }
  return clumps;
}

export function plantBeds(group, data, ground, lifetime) {
  const beds = shrubBeds(data);
  if (!beds.length) return;
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),
    new THREE.MeshStandardMaterial({ roughness: .95 }), beds.length * 3);
  mesh.name = 'Namsan flower beds';
  mesh.castShadow = mesh.receiveShadow = true;
  const matrix = new THREE.Matrix4(), size = new THREE.Vector3();
  beds.forEach(({ x, z, kind, seed }, i) => {
    for (let j = 0; j < 3; j++) {
      const angle = seed % 628 / 100 + j * 2.094;
      const a = x + .44 * Math.cos(angle), b = z + .44 * Math.sin(angle);
      const h = (kind === 'azalea' ? .52 : 1.08) * (.78 + ((seed >>> (j * 4)) & 15) * .027);
      mesh.setMatrixAt(i * 3 + j, matrix.makeRotationY(angle).scale(size.set(.86, h, .72)).setPosition(a, ground(a, b) + h * .61, b));
    }
  });
  // 먼 떨기는 공 하나를 상자 하나로 바꾼다. 색은 떨기마다의 것을 곱한다.
  const colors = new Float32Array(beds.length * 9), color = new THREE.Color(), bush = [box([1.55, 1.55, 1.55], [0, 0, 0], '#ffffff', { paint: true, rough: .95, taper: [.8, .8] })];
  Object.assign(mesh.userData, { colors, far: { lod: [], impostor: bush }, mirrored: true });
  function paint(season) {
    beds.forEach(({ kind, seed }, i) => {
      const leaf = [0x7f993e, 0x427136, 0x996437, 0x716054][season];
      const flower = kind === 'azalea' ? season === 0 && 0xe77498 : season === 1 && 0xeab1c3;
      for (let j = 0; j < 3; j++) {
        const bloom = flower && (seed + j) % (kind === 'azalea' ? 2 : 5) === 0;
        color.setHex(bloom ? flower : leaf).multiplyScalar(.75 + (seed % 47) / 100).toArray(colors, (i * 3 + j) * 3);
      }
    });
    mesh.userData.repainted?.();
  }
  paint(seasonUniform.value);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(colors.slice(), 3);
  lifetime.push(onSeason(paint));
  group.add(mesh);
}
