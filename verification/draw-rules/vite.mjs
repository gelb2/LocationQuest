// 정본: [새 그래픽을 넣는 조건](../../design/RENDERING-STRATEGY-CANON.md#새-그래픽을-넣는-조건)
// 그리기 조건을 어긴 코드가 있거나, 관문을 켠 뒤 장면 검사가 어긋난 것을 찾으면 vite 가 굽기를 시작하기 전에 멈춘다. npm 대본을 거치지 않고 vite build 를 바로 불러도 같다.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { missing, told as listed } from './check.mjs';
import { findBans, repository, scan, sources, told } from './frustum-ban.mjs';
import { cheatStops } from './stage.mjs';

/** 네 화면의 장면 검사를 다른 프로세스로 돌린다. 같은 소스에서 앞서 본 답이 있으면 다시 열지 않는다. */
const seeScene = cheat => spawnSync(process.execPath, ['verification/check-draw-scene.mjs', ...cheat ? ['--list'] : []], { cwd: repository, stdio: 'inherit' }).status === 0;
/** `cheat` 는 측정용 치트빌드다. 운영에 올리는 빌드는 이 값을 넘기지 못한다: 치트로 구운 산출물은 cheat-free.mjs 가 막는다. */
export function drawRules({ cheat = false, scene = seeScene } = {}) {
  const seen = new Set(), late = [];
  const stop = (text, name = 'frustum') => {
    if (cheat && !cheatStops[name]) { console.warn(text + '\n측정용 치트빌드라 목록만 찍고 이어 갑니다.'); return; }
    throw new Error(text);
  };
  return {
    name: 'draw-rules',
    apply: 'build',
    enforce: 'pre',
    buildStart() {
      const files = sources();
      for (const file of files) seen.add(join(repository, file));
      const found = scan(repository, files);
      if (found.length) stop(told(found));
      const lacking = missing({ bans: [] });
      if (lacking.length) stop('그리는 조건이 빠져 빌드를 멈춥니다. 고친 뒤 npm run check:draw-rules 로 다시 봅니다.\n' + listed(lacking), 'rules');
      // 장면 검사는 빠진 자리를 다 채워 stage.mjs 의 rules 를 true 로 바꾼 때부터 돈다.
      if (cheatStops.rules && !scene(cheat)) throw new Error('장면 검사가 어긋난 것을 찾아 빌드를 멈춥니다. 고친 뒤 npm run check:draw-scene 으로 다시 봅니다.');
    },
    // 정해 둔 폴더 밖에서 끌어온 코드도 묶음에 들어가면 본다.
    transform(text, id) {
      const [file] = id.split('?');
      if (id.startsWith('\0') || file.includes('/node_modules/') || seen.has(file) || !/\.[cm]?[jt]sx?$/.test(file)) return null;
      late.push(...findBans(file, text).map(each => ({ file, ...each })));
      return null;
    },
    buildEnd(error) { if (!error && late.length) stop(told(late.splice(0))); },
  };
}
