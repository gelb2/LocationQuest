// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 대본이 함께 쓰는 자리와 도구. 기기 번호와 팀 값은 .local-data/ios/local.json 에만 두고 커밋하지 않는다.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url)), own = join(root, '.local-data/ios'), web = join(own, 'web'), app = 'com.gelb2.locationquest.validation';
export const run = (tool, args, options = {}) => execFileSync(tool, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28, ...options });
/** { team, devices: { iphone, ipad } } */
export const local = () => JSON.parse(readFileSync(join(own, 'local.json')));
/** `--이름=값` 을 읽는다. */
export const options = args => { const all = Object.fromEntries(args.filter(arg => arg.startsWith('--')).map(arg => { const [name, ...rest] = arg.slice(2).split('='); return [name, rest.length ? rest.join('=') : '1']; })); return { value: (name, plain) => all[name] ?? plain, plain: args.filter(arg => !arg.startsWith('--')) }; };
/** 이 파일을 직접 실행했는가. 시험은 함수만 가져다 쓴다. */
export const direct = meta => process.argv[1] && fileURLToPath(meta.url) === process.argv[1];
