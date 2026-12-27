// 정본: [스스로 싸우는 탱크](../../../design/BATTLE-CANON.md#스스로-싸우는-탱크)
// 미사일 포드가 스스로 쏠 때의 차례: 가득 차면 다 쓸 때까지 이어 쏘고, 다 쓰면 가득 찰 때까지 채운다.
import { POD } from '../../../game-mode/src/weapons/catalog.js';

/** 게이지를 넣으면 지금 이어 쏠 차례인지 답한다. 매 장면 부른다. */
export function podBurst() {
  let filling = false;
  return gauge => {
    if (gauge >= POD.gauge) filling = false;
    else if (gauge < 1) filling = true;
    return !filling;
  };
}
