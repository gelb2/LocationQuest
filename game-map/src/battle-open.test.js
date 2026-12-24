// 정본: [공용 지도와 두 모드](../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// 모듈을 옮기면서 잘못 이은 자리를 잡는다. 문서·그림판·소리·렌더러만 대역이다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fight, openedBattle } from '../../verification/battle-open/open-battle.mjs';

test('전투를 진짜로 열어 투입하고, 탐색으로 갔다가 다시 투입하고, 치운다', async () => {
  const battle = await openedBattle();
  battle.opened(false);
  fight(battle, 90);
  assert.ok(battle.point.every(Number.isFinite));
  assert.ok(battle.recoveryStart.navigation);
  battle.dispose();
  fight(battle, 30);
  battle.dispose();
  battle.destroy();
});
