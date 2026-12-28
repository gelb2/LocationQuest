// 정본: [촬영 지점의 모습](../../../design/GRAPHICS-RENDERING-CANON.md#촬영-지점의-모습)
// 설정이 부품 모형(parts:<해시>)을 이름한 건물의 도형. 받는 파일, 지문, 푸는 함수는 3D(world-real/tile-part-models.js)와 같다. 작업 스레드만 부른다.
import * as THREE from 'three';
import { mapBuffers } from '../mapped/buffer-pool.js';
import { partsHash } from '../mapped/building-settings.js';
import { openModels, signOf } from '../world-real/factory/baked.js';
import { partsModel } from '../world-real/factory/index.js';
import means from '../world-real/factory/texture-means.json' with { type: 'json' };
import { KINDS, layerOf } from '../world-real/factory/texture-synth.js';
import { wallPrints } from './wall-print.js';

/** 벽의 재질 층마다의 평균색(선형). 벽의 꼭짓점 색은 이 색에 곱할 색조다. */
export const wallMeans = KINDS.map(({ id }) => means[id]);

/** 벽의 재질 층마다의 2D 선형광 무늬 표(wall-inks.json). WebGL이나 추가 내려받기 없이 공유한다. */
export const wallPatterns = wallPrints(KINDS.map(({ id }) => id));

/** 모형을 짓는 함수가 마감에서 읽는 값. 3D의 material-library.js 는 여기에 텍스처와 셰이더 재질을 더 만든다. 2D는 wall-inks.json 무늬를 쓰므로 WebGL 재질은 만들지 않는다. */
export const wallFinishes = {
  layerOf, tileSize: KINDS.map(({ tile: [x, y] }) => ({ x, y })),
  tintFor(kind, target, low = .45, high = 2.1) {
    const base = wallMeans[layerOf[kind]];
    return new THREE.Color(target).toArray().map((value, at) => Math.min(high, Math.max(low, value / Math.max(base[at], .02))));
  },
};

const contextOf = item => ({ outlines: [item.ring], holes: item.holes, year: item.year, use: item.use, heightM: item.heightM, floors: item.floors });

/** 조각 하나의 모형들을 받는다. `models` 는 건물 번호마다 도형을 만드는 함수이고, 받지 못한 건물은 들어 있지 않다.
 * 빌드가 미리 세운 묶음에 지문이 같은 모형이 있으면 그것을 풀고, 없으면 모형 파일로 짓는다. 다 쓰면 `close` 로 묶음의 버퍼를 돌려준다. */
export async function partFiles(settings, id, items) {
  let bytes = await settings.meshes(id), find;
  const models = new Map();
  /** 두 번 불러도 버퍼는 한 번만 돌려준다. */
  function close() {
    const held = bytes;
    bytes = find = undefined;
    models.clear();
    if (held) mapBuffers.give(held.buffer);
  }
  try { find = bytes && openModels(bytes); } catch (error) { console.error(error); }
  try {
    await Promise.all(items.map(async item => {
      const hash = partsHash(item.settings), context = contextOf(item), open = find?.(item.id, signOf(hash, context));
      if (open) { models.set(item.id, open); return; }
      try {
        const json = await settings.model(hash);
        models.set(item.id, () => partsModel(json, { ...context, lib: wallFinishes }));
      } catch (error) { console.error(error); }
    }));
  } catch (error) { close(); throw error; }
  return { models, close };
}

/** 푼 모형의 큰 배열을 풀에 돌려준다. 도형의 `dispose` 는 그 도형을 메시에 얹은 landmarks.js 가 먼저 부른다. */
export function dropPart({ parts, wall }) {
  for (const geometry of [parts, wall]) if (geometry) {
    for (const { array } of Object.values(geometry.attributes)) mapBuffers.recycle(array);
    mapBuffers.recycle(geometry.index?.array);
  }
}
