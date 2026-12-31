// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
// 파괴에 쓰는 도형과 재질: 외벽 조각의 상자, 파편용으로 나눈 외벽 재질, 깨진 단면의 재질, 잔조각의 벽 색.
import { Color } from 'three';
import { bldDmgMat, exposedCoreMat, rubbleMat } from '../../../game-mode/src/world/buildings.js';
import { facadeGrid } from '../mapped/facade-grid.js';
import { paletteOf, styleOf } from '../world-real/factory/exterior.js';
import { staged } from '../world-real/stage-paint.js';
import { farColour } from '../world-real/wall-far.js';
import { litTwin } from '../render/merge.js';
import { batches } from './scene.js';
import { skipId } from './skip-id.js';
import * as THREE from '../render/three.js';

// 상자의 면마다 모서리 네 개를 쓴다. 창 한 칸(2.4m)·한 층의 무늬를 맞추는 UV만 폭별로 다르다.
const box = new THREE.BoxGeometry(), { position, normal, uv } = box.attributes;
const rim = new THREE.BufferAttribute(new Float32Array(uv.count * 3), 3);
for (let i = 0; i < uv.count; i++) rim.setXYZ(i, 2, 2, .5);
export const pieceGeos = [1, 2, 3].map(bays => {
  const geometry = new THREE.BufferGeometry(), coords = new THREE.BufferAttribute(new Float32Array(uv.count * 2), 2);
  for (let i = 0; i < uv.count; i++) coords.setXY(i, uv.getX(i) * bays / facadeGrid.columns, uv.getY(i) / facadeGrid.rows);
  geometry.setIndex(box.index);
  geometry.setAttribute('position', position);
  geometry.setAttribute('normal', normal);
  geometry.setAttribute('uv', coords);
  geometry.setAttribute('rim', rim);
  geometry.computeBoundingSphere();
  return geometry;
});
// 세 폭이 상자를 함께 쓰면서 줄어든 도형 두 개의 UUID만큼 난수 차례를 넘긴다.
skipId();
skipId();
export const pieceGeo = width => pieceGeos[Math.min(2, Math.max(0, Math.round(width / 2.4) - 1))];

const wall = new Color(), dust = [.2, .187, .168];
/** 잔조각에 칠할 벽 색(선형). 서 있는 벽의 색에 콘크리트 색을 섞는다. */
export function hueOf(item) {
  wall.set(paletteOf(item).facade);
  return [wall.r, wall.g, wall.b].map((value, i) => value * .45 + dust[i] * .55);
}

// 깨진 단면과 콘크리트도 벽처럼 멀어지면 LOD 와 임포스터의 셰이더로 그린다.
const rubbleColors = new Map([rubbleMat, exposedCoreMat, bldDmgMat].map(mat => [staged(mat, 'ruin', farColour()), mat.color.clone()]));

export function ruinPaint(facades, cover) {
  // 지도의 콘크리트는 실제 동네 색에 맞춰 원본 시안보다 어둡다. 잔해도 같은 만큼 낮춘다.
  // 이 재질들은 전투를 다시 만들어도 같은 것이다. 처음 색에서 셈해야 만들 때마다 더 어두워지지 않는다.
  for (const [mat, color] of rubbleColors) mat.color.copy(color).multiplyScalar(.5);
  // 파편은 인스턴스로 그린다. 외벽과 같은 값의 재질을 따로 두어 셰이더를 프레임마다 다시 고르지 않게 한다.
  // 서울의 여러 창 번호가 같은 마감 재질을 가리킨다. 같은 재질은 한 번만 복제한다.
  const shards = new Map();
  for (const mat of facades) {
    if (shards.has(mat)) skipId();
    else shards.set(mat, litTwin(mat));
  }
  const trims = staged(new THREE.MeshStandardMaterial({ name: 'Battle trims', vertexColors: true, roughness: .86 }), 'ruin', farColour());
  trims.color.setScalar(1);
  cover?.prepare([trims, rubbleMat, exposedCoreMat, bldDmgMat, ...shards.values()]);
  return {
    trims, shards: [...shards.values()],
    /** 파편 재질. 인스턴스로 그려 마감 값을 싣지 않으므로, 팔레트 12종 가운데 그 건물의 벽 색과 무늬에 가장 가까운 것을 쓴다. */
    shardOf: item => shards.get(facades[styleOf(item)]),
    /** 이 지도의 외벽을 비추는 재질과 그 묶음은 전투와 함께 놓는다. */
    release() { for (const mat of [...shards.values(), trims]) { batches.releaseMaterial(mat); mat.dispose(); } },
  };
}
