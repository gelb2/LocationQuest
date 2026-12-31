// 테스트 담당의 입력(in/), 출력(out/), 원자료(runs/)와 사용자가 한 말(orders.txt)이 있는 폴더. 공개 저장소에 올리지 않으므로 공용 .git 폴더 안에 둔다.
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';

export const repository = join(import.meta.dirname, '../..');
export const git = (...args) => { try { return execFileSync('git', ['-C', repository, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 1 << 28 }).trim(); } catch { return null; } };
/** LQ_TEST_GATE로 바꿀 수 있다(시험용). 없으면 멈춘다. 자료 없이 통과하는 일이 없게 한다. */
export function dataFolder() {
  const folder = process.env.LQ_TEST_GATE ?? join(git('rev-parse', '--path-format=absolute', '--git-common-dir'), 'team/test-gate');
  try { return realpathSync(folder); } catch { throw new Error(`시험 자료 폴더가 없습니다: ${folder}`); }
}
