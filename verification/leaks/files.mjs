// 정본: [메모리와 끊김](../../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 게임의 모듈이 읽는 자료 목록과 지도 자료를 파일에서 준다. 작업 스레드도 읽으므로 three.js 를 끌어오지 않는다. 끌어오면 쉬는 스레드마다 메모리를 더 쥔다.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
const js = source => ({ shortCircuit: true, format: 'module', source });
const later = () => new Promise(done => setImmediate(done));

/** Vite가 풀어 주는 자료 목록을 파일에서 바로 적는다. */
function globbed(url) {
  return readFileSync(new URL(url), 'utf8').replaceAll('import.meta.env.BASE_URL', '"/game-map/"').replaceAll(/import\.meta\.env\.\w+/g, 'false')
    .replace(/import\.meta\.glob\('\.\/(.*?)\*\.json'[^)]*\)/g, (call, dir) => {
      const at = new URL('./' + dir, url), names = readdirSync(at).filter(name => name.endsWith('.json'));
      return `({${names.map(name => {
        const text = readFileSync(new URL(name, at), 'utf8');
        return `${JSON.stringify('./' + dir + name)}: ${/eager/.test(call) ? text : `() => Promise.resolve(${text})`}`;
      }).join(',')}})`;
    });
}
// 나중에 건 것이 먼저 불린다.
registerHooks({
  load(url, context, next) {
    if (/\/game-(map|mode)\/.*\.json$/.test(url)) return js('export default ' + readFileSync(new URL(url), 'utf8'));
    if (/\/src\/.*\.js$/.test(url) && readFileSync(new URL(url), 'utf8').includes('import.meta.glob(')) return js(globbed(url));
    return next(url, context);
  },
});

/** 지금까지 읽은 지도 자료(저장소에서 본 자리). 찾았는데 없던 것도 적는다. */
export const served = new Set();
/** 지도 자료를 `game-map/public`에서 읽는다. 읽을 때마다 `touch` 를 부른다. */
export function serveFiles(touch = () => {}) {
  globalThis.fetch = async (url, { signal } = {}) => {
    signal?.throwIfAborted?.();
    touch();
    await later();
    const path = decodeURIComponent(String(url).replace(/^https?:\/\/[^/]+/, '').split('?')[0]).replace(/^\/game-map\//, fileURLToPath(new URL('game-map/public/', root)));
    served.add(path.replace(fileURLToPath(root), ''));
    return existsSync(path) ? new Response(readFileSync(path)) : new Response('', { status: 404 });
  };
}
