// 정본: [메모리와 끊김](../design/RENDERING-STRATEGY-CANON.md#메모리와-끊김)
// 빌드한 결과물에서 첫 로딩이 부르는 파일이 모두 있는지 본다. 받아 두는 코드를 기기 등급마다 그대로 돌리고, 네트워크 대신 결과물 폴더를 읽는다.
// 이름 하나가 어긋나면 휴대폰의 2D 주소가 받아 두기를 그만두고 막을 걷었다. `node verification/check-launch-files.mjs <폴더>`
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** 등급마다 그림의 이름이 다르다. 압축 그림을 읽는 칩과 못 읽는 칩을 모두 본다. */
export const devices = { '휴대폰': [390, true], '휴대폰, 압축 그림 없음': [390, false], '태블릿': [820, true], '데스크톱': [0, false] };
const packed = ['WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_etc'];

/** 한 등급이 부른 파일과 그 가운데 없는 것. */
export async function missingFiles(folder, [side, packs]) {
  const asked = new Set(), missing = new Set();
  const fetch = async address => {
    const { pathname } = new URL(address, 'http://build'), file = join(folder, decodeURIComponent(pathname));
    // 운영자가 고친 건물은 서버가 답한다. 결과물에는 없다.
    if (pathname.startsWith('/api/')) return Response.json({}, { status: 404 });
    asked.add(pathname);
    if (existsSync(file)) return new Response(readFileSync(file));
    missing.add(pathname);
    return new Response(null, { status: 404 });
  };
  const context = { getSupportedExtensions: () => packs ? packed : [], getExtension: () => null };
  Object.assign(globalThis, { fetch, location: new URL('http://build/game-map/'), screen: { width: side, height: side }, matchMedia: () => ({ matches: side > 0 }),
    document: Object.assign(new EventTarget(), { hidden: false, createElement: () => ({ getContext: () => context, canPlayType: () => 'probably' }) }) });
  registerHooks({ load(url, given, next) {
    const loaded = next(url, given);
    return /\/game-(?:map|mode)\/src\//.test(url) && loaded.source ? { ...loaded, source: String(loaded.source).replaceAll('import.meta.env.BASE_URL', "'/game-map/'").replaceAll('import.meta.env.DEV', 'false') } : loaded;
  } });
  const map = '../game-map/src/', base = '/game-map/cities/seoul/', options = { fetcher: fetch, signal: new AbortController().signal };
  const [{ receiveTiles }, { receiveSurroundings }, { loadBuildingSettings }, { mapPacks }, { tileReach }, { startTiles }, { holdScene }] = await Promise.all(
    [map + 'world-real/launch-files.js', map + 'battle/launch-surroundings.js', map + 'mapped/building-settings.js', map + 'mapped/map-shelf.js', map + 'world-real/tile-stream.js', '../game-map/tools/pack-flight.mjs', map + 'mapped/load-scene.js'].map(path => import(path)));
  const index = JSON.parse(readFileSync(join(folder, base, 'tiles/index.json'))), [first] = startTiles(index, undefined, tileReach(side > 0, { battle: true }).open);
  const { packs: files } = mapPacks(index), failed = [];
  for (const name of JSON.parse(readFileSync(join(folder, 'game-map/battle-prefetch.json')))) await fetch('/game-map/' + name);
  for (const pack of files) await fetch(base + (pack.file ?? pack));
  const settings = await loadBuildingSettings({ base, ...options }), origin = Object.values(index.regions)[0];
  await receiveTiles(base, index, first, options).catch(error => failed.push(error));
  await receiveSurroundings(base, { origin, aim: { x: 0, z: 0 }, ids: first, settings, ...options }).catch(error => failed.push(error));
  // 2D 단추와 걷는 길이 쓸 구역의 자료. 다른 동네로 옮기면 그 구역의 것을 받는다.
  for (const id of Object.keys(index.regions)) await holdScene(join('/', base, 'data', id, '/'), options).catch(error => failed.push(error));
  return { asked: asked.size, missing: [...missing], failed: failed.map(String) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , folder, name] = process.argv;
  if (!folder || !existsSync(join(folder, 'game-map/index.html'))) { console.error('검사할 산출물이 없습니다.', folder ?? ''); process.exit(1); }
  if (name) {
    const { asked, missing, failed } = await missingFiles(folder, devices[name]), bad = missing.length + failed.length;
    for (const path of missing) console.error('빌드에 없는 파일', path);
    if (failed.length) console.error(failed.join('\n'));
    console.log(`첫 로딩이 부르는 파일(${name}): ${asked}개, 없는 것 ${missing.length}개`);
    process.exit(bad ? 1 : 0);
  }
  // 등급은 모듈을 읽을 때 정해지므로 등급마다 새 프로세스에서 본다.
  const failed = Object.keys(devices).filter(each => spawnSync(process.execPath, ['--no-warnings', process.argv[1], folder, each], { stdio: 'inherit' }).status);
  if (failed.length) process.exit(1);
}
