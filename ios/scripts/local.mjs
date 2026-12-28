// 정본: [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 대본이 함께 쓰는 자리와 도구. 기기 번호와 팀 값은 .local-data/ios/local.json 에만 두고 커밋하지 않는다.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ios } from '../../scripts/app-name.mjs';

export const root = fileURLToPath(new URL('../../', import.meta.url)), own = join(root, '.local-data/ios');
/** 정식 앱과 시험판. `target` 은 프로젝트와 실행 파일의 이름이고, `work` 에 프로젝트와 앱에 넣을 파일, 구운 앱이 생긴다. */
export const app = { ...ios.app, target: 'SeoulBreach', work: join(own, 'app') }, trial = { ...ios.trial, target: 'SBCheat', work: join(own, 'trial') };
/** 앱에 넣을 웹 파일의 자리. */
export const web = ({ work }) => join(work, 'assets/web');
export const run = (tool, args, options = {}) => execFileSync(tool, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], maxBuffer: 1 << 28, ...options });
/** { team, devices: { iphone, ipad } } */
export const local = () => JSON.parse(readFileSync(join(own, 'local.json')));
/** `--이름=값` 을 읽는다. */
export const options = args => { const all = Object.fromEntries(args.filter(arg => arg.startsWith('--')).map(arg => { const [name, ...rest] = arg.slice(2).split('='); return [name, rest.length ? rest.join('=') : '1']; })); return { all, value: (name, plain) => all[name] ?? plain, plain: args.filter(arg => !arg.startsWith('--')) }; };
/** `--before=판,판` 에 적은 판을 여는 조건. 첫 화면의 문이 없던 옛 판만 적는다. 적지 않은 판은 첫 화면의 단추로 들어간다. */
export const entryOf = (value, build) => String(value('before') ?? '').split(',').includes(build) ? { entry: 'address' } : {};
/** 이 파일을 직접 실행했는가. 시험은 함수만 가져다 쓴다. */
export const direct = meta => Boolean(process.argv[1]) && fileURLToPath(meta.url) === process.argv[1];
/** 앱이 말한 `[프로세스]` 줄에서 번호를 읽는다. web 은 계산, gpu 는 그리기를 맡은 프로세스다. */
export const processes = line => line.startsWith('[프로세스]') ? Object.fromEntries([...line.matchAll(/\b(app|web|gpu)=(\d+)/g)].map(([, name, id]) => [name, Number(id)]).filter(([, id]) => id)) : undefined;
/** 앱의 말이 끝났음을 뜻하는 줄. */
export const over = line => /^\[(?:끝|열기 실패)\]/.test(line);
/** 맥의 프로세스로 도는가. 시뮬레이터와 `mac` 은 맥의 도구로 바로 볼 수 있다. */
export const onMac = name => name === 'mac' || name.startsWith('sim:');
