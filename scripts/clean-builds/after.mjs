// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const tool = fileURLToPath(new URL('../clean-builds.mjs', import.meta.url));
/** 새 빌드가 실제로 돌아간 것을 확인한 대본이 끝에서 부른다. 정리가 실패해도 부른 대본의 결과는 바뀌지 않고 까닭만 화면에 남는다. 표준 출력은 부른 대본의 것이라 쓰지 않는다. */
export function cleanAfter(build, why, { command = [process.execPath, tool], say = console.error } = {}) {
  const [program, ...args] = command, { status, error } = spawnSync(program, [...args, '--apply', '--after=' + build, '--why=' + why], { stdio: ['ignore', 2, 2], timeout: 600000 });
  if (status !== 0) say('빌드 정리를 끝내지 못했다. 빌드는 그대로 쓸 수 있다: ' + (error?.message ?? '끝 코드 ' + status));
}
