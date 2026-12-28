// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
import { spawnSync } from 'node:child_process';

// 깃 훅 안에서 불리면 GIT_DIR 이 부른 저장소를 가리켜 다른 작업 사본에 물어도 그쪽의 답이 온다.
const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
/** 저장소를 읽기만 한다. 끝 코드와 출력을 그대로 돌려준다. */
export const git = (at, ...args) => spawnSync('git', ['-C', at, ...args], { encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 28, env });
