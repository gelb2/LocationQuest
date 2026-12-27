// 정본: [새 그래픽을 넣는 조건](../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 빌드에 들어가는 코드에서 화면 밖 컬링을 끄는 자리를 찾는다. 하나라도 있으면 실패한다.
import { scan, sources, told } from './draw-rules/frustum-ban.mjs';
import { overdue } from './draw-rules/stage.mjs';

const files = sources(), found = scan(undefined, files), late = overdue('frustum', found.length);
for (const text of [found.length && told(found), late]) if (text) { console.error(text); process.exitCode = 1; }
console.log(`화면 밖 컬링 검사 파일 ${files.length}개, 끄는 자리 ${found.length}곳`);
