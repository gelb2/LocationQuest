// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 장면 한 벌을 열어 답을 부모(check-draw-scene.mjs)에게 보낸다. 받는 것은 `{ device, part, seen }` 이다(live.mjs 의 drawn). 부모 없이 바로 부르면 둘째 인자로 받은 파일에 답을 적는다.
// live.mjs 가 three.js 를 고쳐 읽게 한 뒤에야 three.js 를 쓰는 모듈을 읽을 수 있다. 여기서 바로 들여오는 것은 live.mjs 하나다.
import { writeFileSync } from 'node:fs';
import { drawn, served } from './live.mjs';

const view = await drawn({ ...JSON.parse(process.argv[2]), say: say => process.send?.({ say }) });
// 작업 스레드와 게임의 시계가 남아 있어 스스로 끝낸다.
const answer = { view, reads: [...served] };
if (process.send) process.send(answer, () => process.exit(0)); else { writeFileSync(process.argv[3], JSON.stringify(answer)); process.exit(0); }
