// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 파괴에 쓰는 도형과 재질: 외벽 조각의 상자, 파편용으로 나눈 외벽 재질, 깨진 단면의 재질, 잔조각의 벽 색.
import { Color } from 'three';
import { bldDmgMat, exposedCoreMat, rubbleMat } from '../../../game-mode/src/world/buildings.js';
import { facadeGrid } from '../mapped/facade-grid.js';
import { buildingStyle, districtPalette } from '../mapped/spatial.js';
import { litTwin } from './merge.js';
import { batches } from './scene.js';
import * as THREE from './three.js';

/** 외벽 조각의 상자. 창 한 칸의 폭(2.4m)과 한 층의 높이가 실물 크기로 남도록 칸 수가 다른 세 가지를 둔다. */
export const pieceGeos = [1, 2, 3].map(bays => {
  const geometry = new THREE.BoxGeometry(1, 1, 1).toNonIndexed(), { uv } = geometry.attributes, count = uv.count, rim = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { uv.setXY(i, uv.getX(i) * bays / facadeGrid.columns, uv.getY(i) / facadeGrid.rows); rim.set([2, 2, .5], i * 3); }
  geometry.setAttribute('rim', new THREE.BufferAttribute(rim, 3));
  geometry.computeBoundingSphere();
  return geometry;
});
export const pieceGeo = width => pieceGeos[Math.min(2, Math.max(0, Math.round(width / 2.4) - 1))];

const hues = new Map(districtPalette.map(({ facade }) => [facade, new Color(facade).toArray().map((value, i) => value * .45 + [.2, .187, .168][i] * .55)]));
/** 잔조각에 칠할 벽 색(선형). */
export function hueOf(item) {
  const paint = districtPalette[buildingStyle(item)].facade;
  return hues.get(paint);
}

const rubbleColors = new Map([rubbleMat, exposedCoreMat, bldDmgMat].map(mat => [mat, mat.color.clone()]));

export function ruinPaint(facades, cover) {
  // 지도의 콘크리트는 실제 동네 색에 맞춰 원본 시안보다 어둡다. 잔해도 같은 만큼 낮춘다.
  // 이 재질들은 전투를 다시 만들어도 같은 것이다. 처음 색에서 셈해야 만들 때마다 더 어두워지지 않는다.
  for (const [mat, color] of rubbleColors) mat.color.copy(color).multiplyScalar(.5);
  // 파편은 인스턴스로 그린다. 외벽과 같은 값의 재질을 따로 두어 셰이더를 프레임마다 다시 고르지 않게 한다.
  const shards = new Map(facades.map(mat => [mat, litTwin(mat)]));
  const trims = new THREE.MeshStandardMaterial({ name: 'Battle trims', vertexColors: true, roughness: .86 });
  trims.color.setScalar(1);
  cover?.prepare([trims, rubbleMat, exposedCoreMat, bldDmgMat, ...shards.values()]);
  return {
    trims, shards: [...shards.values()],
    /** 그 건물의 외벽과 같은 값을 가진 파편 재질. */
    shardOf: item => shards.get(facades[buildingStyle(item)]),
    /** 이 지도의 외벽을 비추는 재질과 그 묶음은 전투와 함께 놓는다. */
    release() { for (const mat of [...shards.values(), trims]) { batches.releaseMaterial(mat); mat.dispose(); } },
  };
}
