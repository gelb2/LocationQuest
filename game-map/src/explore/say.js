// 정본: [화면 배치](../../../design/UI-CANON.md#화면-배치)
import { openLanguage, say } from '../shared/copy/index.js';

/** 상태 줄에 고른 언어로 적는다. 전투를 준비하지 않은 지도는 고른 언어를 아직 받지 않아, 받은 뒤에 한 번 더 적는다. */
export const tongueLine = status => (line, values = () => undefined) => {
  const tell = () => { status.textContent = say(line, values()); return status.textContent; }, told = tell();
  openLanguage().then(() => { if (status.textContent === told) tell(); });
};
