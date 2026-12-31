// 정본: [루프 결산 리포트](../../../design/BATTLE-CANON.md#루프-결산-리포트)
import { standaloneMode } from '../shared/entry-pass.js';

const home = { name: '메인화면으로 나가기', tells: '전투를 끝내고 메인화면으로 나갑니다.' };
const operations = { name: '작전 선택으로 돌아가기', tells: '전투를 끝내고 작전 선택으로 돌아갑니다.' };

/** 멈춤 화면에서 전투를 끝내는 단추 둘. 탐색은 메인화면으로 나간 뒤에 고른다. `tells` 는 누르면 무슨 일이 생기는지 결산 판에 적는 글이다. */
export const exits = {
  resortie: { name: '재출격', tells: '지금 회차를 끝내고 을지로3가에서 다음 회차를 새로 시작합니다.' },
  get home() { return standaloneMode() === 'battle' ? operations : home; },
};
