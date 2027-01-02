// 정본: [지도 전투](../../../design/BATTLE-CANON.md)
import { Group } from 'three';
import { sceneLifetime, sceneResources } from '../webgl-resources.js';

// 지도는 준비가 끝난 전투만 넘겨받는다. 그 전의 실패와 취소는 여기서 정리한다.
export async function prepareBattleSession(build, signal) {
  const lifetime = sceneLifetime();
  try {
    signal?.throwIfAborted();
    const session = await build(lifetime);
    signal?.throwIfAborted();
    return session;
  } catch (error) {
    try { lifetime.close(); }
    catch (cleanup) {
      throw new AggregateError([error, cleanup], '전투 준비와 정리에 실패했습니다.', { cause: error });
    }
    throw error;
  }
}

// 전투가 열리기 전에는 지도가 조각을 보관한다. 종료 후에도 이전 지도에 붙은
// 콜백을 부르면 닫힌 작업자와 지오메트리를 다시 쓰게 된다.
export function ownTileHooks(lifetime, hooks, field) {
  const names = ['readySteps', 'opened', 'closed', 'joined', 'propped', 'planted', 'keep', 'keepTile', 'cutOff', 'drive', 'avoid', 'ahead', 'standby'];
  const before = names.map(name => hooks[name]);
  const tiles = field.tiles;
  lifetime.defer(() => {
    if (field.tiles !== tiles) return;
    field.ready = false;
    const closing = sceneLifetime();
    for (const tile of tiles.values()) closing.defer(() => hooks.closed(tile));
    try { closing.close(); }
    finally {
      tiles.clear();
      hooks.fallen.clear();
      hooks.forget();
      hooks.lostCars.clear();
      names.forEach((name, index) => { hooks[name] = before[index]; });
    }
  });
}

// 같은 장면에 남는 공용 유닛과 달리 먼지, 균열, 접촉 그림자는 전투를 열 때 새로 만든다.
// 균열 여러 개가 그림과 도형 하나를 함께 쓰므로 한 번에 모아 해제한다.
export function ownEffects(lifetime, objects, textures = []) {
  lifetime.defer(() => {
    const held = new Group();
    held.add(...objects);
    const resources = sceneResources(held);
    resources.useTextures(textures);
    try { resources.release(); }
    finally { held.clear(); }
  });
}
