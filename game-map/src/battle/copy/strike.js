// 정본: [수동 전술 지정 타격](../../../../design/BATTLE-CANON.md#수동-전술-지정-타격)
// 타격마다의 조준 안내, 발동 알림, 뒤따르는 무전. 글은 네 언어 자료의 `argos.breach` 에 있고 운영 화면에서 고친 글이 먼저다.
import { argosCopy } from './argos.js';

/** 지금 언어의 { aim, note, radio }. 제 안내가 없는 타격은 낙하지점 안내를 쓴다. 알림이나 무전이 없는 타격은 그 자리가 빈다. */
export function strikeCopy(name) {
  const { aim, aims, notes, radio } = argosCopy().breach;
  return { aim: aims[name] ?? aim, note: notes[name], radio: radio[name] };
}
