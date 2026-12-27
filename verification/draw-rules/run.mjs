// 정본: [장면 검사](../../design/RENDERING-STRATEGY-CANON.md#그리는-조건)
// 장면 한 벌을 프로세스 하나로 연다. 기기의 등급은 모듈이 처음 읽힐 때 정해지고, 한 프로세스에 장면을 둘 이상 열면 메모리가 1GB를 넘는다.
import { fork } from 'node:child_process';

/** 화면마다 차례로 여는 벌(live.mjs 의 parts). */
const screens = [['walk', 'stream'], ['lap', 'sights']];
/** `[기기, 차례로 열 벌]` 의 목록. 전투가 오래 걸려 앞에 둔다. */
export const chains = (device, part) => [...screens].reverse().flatMap(ids => (device ? [device] : ['phone', 'desktop']).map(each => [each, part ? ids.filter(id => id === part) : ids])).filter(([, ids]) => ids.length);

/** 놓아 준 메모리를 붙들지 않고 바로 돌려주게 한다. 맥의 할당기는 그대로 두면 한 벌에 400MB를 더 쥐고 있다. 앞의 둘은 맥만 읽는다. */
const env = { ...process.env, MallocSpaceEfficient: '1', MallocLargeCache: '0' }, execArgv = ['--no-warnings', '--expose-gc', '--max-semi-space-size=8'];
/** 벌 하나를 열어 `{ view, reads }` 를 준다. `given` 은 live.mjs 의 drawn 이 받는 것이다. 게임이 콘솔에 적는 것은 실패했을 때만 보인다. */
export const runPart = (given, { say = () => {} } = {}) => new Promise((done, fail) => {
  const child = fork(new URL('./device.mjs', import.meta.url), [JSON.stringify(given)], { env, execArgv, stdio: ['ignore', 'pipe', 'pipe', 'ipc'] }), told = [];
  let answer;
  for (const pipe of [child.stdout, child.stderr]) pipe.on('data', text => { told.push(text); if (told.length > 400) told.shift(); });
  child.on('message', message => { if (message.say) say(message.say); else answer = message; });
  child.on('exit', code => { if (code || !answer) fail(new Error(`장면을 열지 못했습니다(${given.device} ${given.part}, 끝난 값 ${code}).\n${Buffer.concat(told).toString().slice(-4000)}`)); else done(answer); });
});
