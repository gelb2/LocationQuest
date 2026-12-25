// 정본: [이어진 지도](../../../design/RENDERING-STRATEGY-CANON.md#이어진-지도)
import { expecting } from '../../../game-mode/src/arrivals.js';
import { beforeMapRetry } from '../mapped/load-scene.js';

const files = {
  hanok: () => import('./hanok.js'),
  gonjiam: () => import('./gonjiam.js'),
  seoul: () => import('./seoul-landmarks.js'),
};

/** 필요한 조각에서만 쓰는 모형 묶음. 받은 것은 간직하고, 못 받은 것은 잊어 다음 조각이 다시 받는다. */
export function tileModules(load = files) {
  const held = new Map();
  function get(name) {
    let request = held.get(name);
    if (!request) {
      held.set(name, request = expecting(load[name]()));
      request.catch(() => held.delete(name));
    }
    return request;
  }
  return {
    /** 지도가 열린 뒤 미리 받는다. 이미 받은 것은 다시 받지 않는다. */
    prefetch(names) { for (const name of names) get(name).catch(() => {}); },
    /** 묶음마다 따로 받는다. 한 번 더 받아도 안 되는 것만 `failed(name, error)` 로 알리고 나머지는 이름대로 준다. */
    async take(names, failed, signal) {
      const found = {};
      await Promise.all(names.map(async name => {
        try {
          found[name] = await get(name).catch(async () => { await beforeMapRetry(signal); return get(name); });
        } catch (error) { failed(name, error); }
      }));
      return found;
    },
  };
}

/** 조각이 일반 건물로 그리지 않는 한옥과 온실의 번호. 한옥은 그 모형을 받았을 때만 뺀다. */
export const modelledIds = (buildings, hanok) => buildings.filter(({ roof, role }) => role === 'greenhouse' || hanok && roof === 'hanok').map(({ id }) => id);
