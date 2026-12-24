// 정본: [웨이브](../../../../design/BATTLE-CANON.md#웨이브)
import { FCS_SPECS } from '../../../../game-mode/src/enemies/assets.js';
import { field } from '../../../../game-mode/src/field/hook.js';
import { tankRoot } from '../../../../game-mode/src/tank/hull.js';

export const wrap = a => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
// 우리 전차의 앞쪽. 자동 조종에서는 적이 이 안에서 먼저 나오고, 이보다 뒤로 처진 적은 빨리 쫓아온다.
export const front = 100 * Math.PI / 180;
export const cover = 720;   // 탱크 둘레 이만큼의 조각을 잇는다

export const ground = 0, bridge = 1, viaduct = 2;
/** 땅, 땅의 다리 위, 고가 위 가운데 어디에 서 있는지. */
export function levelAt({ x, y, z }) {
  const deck = field.deckAt(x, z, y + .5);
  return deck ? deck.topAt ? viaduct : bridge : ground;
}

/** 반지름 `r` 로 도는 헬기가 주포 사거리 안에 드는 가장 높은 자리. 여의도의 330m 지붕 위로 올라가면 어떤 무기도 닿지 않아 다음 웨이브가 막힌다. */
export const airCeiling = r => tankRoot.position.y + Math.sqrt(FCS_SPECS.main.maxRange ** 2 - r * r);
