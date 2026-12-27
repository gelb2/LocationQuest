// 정본: [만든 코스와 새 장소](../../../design/BATTLE-CANON.md#만든-코스와-새-장소)
import { placeName, say, written } from '../shared/copy/index.js';

/** 코스의 이름을 적고 언어를 바꿀 때 다시 적는다. 저장소의 길은 화면 문구, 만든 코스는 운영자가 지은 이름이다. */
export function courseTitle(element, { label, own }) {
  if (own) return written(element, () => { element.textContent = placeName(label); });
  element.dataset.say = label;
  element.textContent = say(label);
  return element;
}
