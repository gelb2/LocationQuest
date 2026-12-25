// 정본: [화면 배치](../../../../design/UI-CANON.md#화면-배치)
import { say, written } from '../../shared/copy/index.js';

/** 참가 중인 코스의 다음 할 일을 지도 위 단추에 적는다. */
export async function courseLink(upcoming, action, always) {
  const step = await upcoming;
  if (!step.href || (!step.active && !step.spot && step.label !== '다음 미션 보기' && !always)) return;
  action.href = step.href;
  written(action, at => { at.textContent = step.title ? step.title + ' · ' + say(step.label) : say(step.label); });
  action.hidden = false;
}
