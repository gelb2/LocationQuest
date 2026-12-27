// 정본: [그림자](../design/RENDERING-STRATEGY-CANON.md#그림자)
// 부서진 자리의 네모만 다시 그린 그림자가 통째로 다시 그린 것과 같은지 두 곳의 낮과 저녁에서 견준다. 한 벌씩 따로 열어 메모리를 1GB 아래로 지킨다.
// 사용: npm run check:shadow-patch
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('shadow-patch/compare.mjs', import.meta.url));
// 일부러 틀린 판이 먼저다. 틀린 것을 잡지 못하면 나머지 결과를 믿을 수 없다.
const runs = [
  ['을지로', '낮', '한 채', '--wrong=작게'], ['을지로', '낮', '한 채', '--wrong=빠뜨림'],
  ...['을지로', '한강공원'].flatMap(place => ['낮', '저녁'].map(when => [place, when])),
];
const bad = [];
for (const run of runs) {
  // macOS는 놓은 큰 배열을 쥐고 있다. 바로 돌려주게 하지 않으면 한 벌이 1GB를 넘는다.
  const { status } = spawnSync(process.execPath, ['--no-warnings', '--expose-gc', '--max-old-space-size=560', '--max-semi-space-size=8', script, ...run], { stdio: 'inherit', env: { ...process.env, MallocLargeCache: '0', MallocNanoZone: '0' } });
  if (status) bad.push(`${run.join(' ')}(끝남 코드 ${status})`);
}
console.log(bad.length ? `실패 ${bad.length}벌: ${bad.join(', ')}` : `${runs.length}벌 모두 통과`);
process.exitCode = bad.length ? 1 : 0;
