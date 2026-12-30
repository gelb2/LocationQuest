import * as THREE from 'three';
import { indoors } from '../lighting.js';
import { detailLayer } from './detail-range.js';
import { GeometryBatch, addBatch } from './geometry.js';
import { drawnNearer } from './far-shaders.js';
import { Parts, partsMaterial } from './parts.js';
import { turnedProfile } from './mesh-utils.js';
import { assembleLotte } from './lotte-tower.js';
import { namsanTowerMeshes, towerSite } from './street-buildings/namsan-tower.js';
import own63 from './han-63.json' with { type:'json' };

/** 땅에서 볼 때 그리는 끝 너머에 서는 남산서울타워. [반지름, 높이] 띠마다 색 하나를 쓴다. 높이는 타워 바닥에서 잰다. */
function towerOutline(x, z, base) {
  const parts = new Parts(), wall = '#e6e4de', pane = '#6f7e86', red = '#c8262e', white = '#f2f2ef';
  const bands = [
    // 산의 몸통. 어느 방향에서도 실제 지형보다 낮다.
    ['#3d4a33', [[450, -190], [350, -160], [180, -98], [80, -62], [8, -20]]],
    ['#dcd9d2', [[6.3, -30], [5.8, 94.6]]],
    ['#4a4e51', [[5.8, 94.6], [8.4, 97.2], [15.4, 99]]],
    [wall, [[15.4, 99], [15.4, 102]]], [pane, [[15.4, 102], [15.4, 104.6]]], [wall, [[15.4, 104.6], [15.4, 109.1]]],
    [pane, [[15.4, 109.1], [15.4, 111.7]]], [wall, [[15.4, 111.7], [15.4, 113.7], [13.2, 114], [13.2, 117.1]]],
    [pane, [[13.2, 117.1], [13.2, 119.3]]], [wall, [[13.2, 119.3], [13.2, 122.6]]], [pane, [[13.2, 122.6], [13.2, 124.8]]],
    [wall, [[13.2, 124.8], [13.2, 126.9], [9.5, 126.9], [9.5, 131.3], [7.1, 131.6], [7.1, 135.7], [3.9, 135.7]]],
    // 철탑은 비어 있는 만큼 가늘게 잡는다.
    [red, [[3.9, 135.7], [3, 150.4]]], [white, [[3, 150.4], [3, 165]]], [red, [[3, 165], [2.8, 176.4]]], [white, [[2.8, 176.4], [2.6, 187.8]]],
    [red, [[2.6, 187.8], [2.1, 196.2]]], [white, [[2.1, 196.2], [1.6, 204.5]]], [red, [[1.6, 204.5], [1.4, 212.4]]],
    [white, [[1.8, 212.4], [1.8, 222.8], [.3, 223.5], [.1, 236.7]]],
  ];
  for (const [color, profile] of bands) parts.add(turnedProfile(profile, 12, null), [x, base, z], color);
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'color']) geometry.setAttribute(name, new THREE.Float32BufferAttribute(parts[name], 3));
  geometry.setIndex(parts.index);
  const glow = { value: 0 }, material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .7, metalness: 0 });
  material.customProgramCacheKey = () => 'far-tower';
  material.onBeforeCompile = shader => {
    shader.uniforms.towerGlow = glow;
    shader.vertexShader = `uniform float towerGlow; varying float towerLight;\n` + shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      towerLight = towerGlow * step(${(base - 5).toFixed(1)}, position.y);
      ${drawnNearer}`);
    shader.fragmentShader = 'varying float towerLight;\n' + shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * towerLight;');
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'Far N Seoul Tower';
  // 셰이더가 눈 쪽으로 당겨 그리므로 카메라가 보는 끝보다 멀어도 보인다. 화면의 네 옆면으로만 거른다.
  // 폭 900m 인 산의 몸통까지 감싼 공은 타워보다 훨씬 넓다. 띠의 테두리 원마다 옆면에 가장 가까운 점을 견주면 둘레가 도형과 같다.
  geometry.computeBoundingSphere();
  const seen = new Set(), pts = [];
  for (let i = 0, a = geometry.attributes.position.array; i < a.length; i += 3) {
    const key = `${a[i].toFixed(2)},${a[i + 1].toFixed(2)},${a[i + 2].toFixed(2)}`;
    if (!seen.has(key)) { seen.add(key); pts.push(a[i], a[i + 1], a[i + 2]); }
  }
  const verts = Float32Array.from(pts);
  mesh.intersectsFrustum = ({ planes }) => {
    for (let i = 0; i < 4; i++) {
      const { normal: { x: nx, y: ny, z: nz }, constant: c } = planes[i];
      let inside = false;
      for (let j = 0; j < verts.length; j += 3) if (nx * verts[j] + ny * verts[j + 1] + nz * verts[j + 2] + c >= 0) { inside = true; break; }
      if (!inside) return false;
    }
    return true;
  };
  mesh.visible = false;
  return { mesh, glow };
}

export function farLandmarks(frame, [east, north], detail) {
  const group = new THREE.Group(), namsan = new THREE.Group(), lotte = new THREE.Group(), yeouido = new THREE.Group();
  const tx = towerSite[0] - east, tz = north - towerSite[1], base = 254;
  const tower = namsanTowerMeshes(namsan, { x: tx, z: tz, base }, () => base, detail);
  const point = frame.point(127.102679, 37.512554);
  const glass = partsMaterial('Far Lotte World Tower', detail, [0, -1000, 0]);
  assembleLotte(lotte, { point, floor: 11.35, isTower: true, name: 'Lotte World Tower' }, () => 11.35, glass);
  // The model has its own distant facade. Its separate near window mesh stays with the detailed tile.
  const nearGlass = lotte.children.find(mesh => mesh.isInstancedMesh);
  nearGlass?.dispose();
  nearGlass?.removeFromParent();

  // VWorld gis_buildings/11560000073990, as Seoul tile -17_4 records its outline and height.
  const [x, z] = frame.middle('-17_4'), { baseY, heightM } = own63;
  const shape = { ring: own63.ring.map(([dx, dz]) => [x + dx, z + dz]), holes: [] };
  const roof = new GeometryBatch(), walls = new GeometryBatch();
  roof.floor(shape, () => baseY + heightM);
  walls.walls(shape, baseY, baseY + heightM);
  addBatch(yeouido, roof, new THREE.MeshStandardMaterial({ color: '#b69b71', roughness: .72 }));
  addBatch(yeouido, walls, new THREE.MeshStandardMaterial({ color: '#c5a267', roughness: .32, metalness: .34, emissive: '#80572e', emissiveIntensity: .24 }));
  yeouido.name = '63 Building';
  const outline = towerOutline(tx, tz, base);
  group.add(namsan, lotte, yeouido, outline.mesh);
  group.traverse(object => {
    object.layers.set(detailLayer);
    object.castShadow = object.receiveShadow = false;
    if (object.isMesh && !object.isInstancedMesh) object.geometry.boundingSphere ?? object.geometry.computeBoundingSphere();
  });
  const models = [[namsan, tx, tz, 25], [lotte, ...point, 45], [yeouido, x + own63.point[0], z + own63.point[1], 20]];
  return {
    group, models,
    /** `ridges` 는 땅에서 볼 때 산줄기가 시작하는 거리다. 그 너머의 남산에는 모형 대신 윤곽이 선다. */
    update(target, inner, outer, cells, corner, size, shown, ridges = 0) {
      for (const [model, x, z] of models) {
        const away = Math.hypot(x - target.x, z - target.z);
        const col = Math.floor((x - corner[0]) / size), row = Math.floor((z - corner[1]) / size);
        model.visible = shown && away < outer && !(away < inner && col >= 0 && col < 5 && row >= 0 && row < 5 && (cells >> (row * 5 + col) & 1));
      }
      outline.mesh.visible = ridges > 0 && Math.hypot(tx - target.x, tz - target.z) >= Math.max(ridges, outer);
      group.visible = shown || outline.mesh.visible;
    },
    light(profile) {
      tower.material.userData.dusk.value = indoors(profile, .45);
      glass.userData.dusk.value = indoors(profile);
      outline.glow.value = indoors(profile, .45) * .5;
    },
    dispose() {
      const materials = new Set();
      group.traverse(({ geometry, material }) => {
        geometry?.dispose();
        if (material) materials.add(material);
      });
      for (const material of materials) material.dispose();
    },
  };
}
