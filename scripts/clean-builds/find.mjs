// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 표의 자리에서 빌드를 찾아 종류와 만든 시각을 읽는다. 심볼릭 링크는 따라가지 않는다. 아무것도 쓰지 않는다.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { readCommit } from '../../game-map/tools/build-commit.mjs';
import { derived, made, ownId, places, platforms, setupId } from './places.mjs';

export const look = path => lstatSync(path, { throwIfNoEntry: false });
export const inside = (path, folder) => path === folder || path.startsWith(folder + sep);
/** 지우다 멈춘 것. 지울 때 먼저 이 이름으로 바꾼다. */
export const doomed = '.clean-builds.';
const names = folder => { try { return readdirSync(folder).sort(); } catch { return []; } };
const file = path => { const found = look(path); return found?.isFile() ? found : undefined; };

/** `at` 의 *를 실제 이름으로 푼다. 가는 길이나 끝이 링크면 `links` 에 넣고 넘어간다. 지우다 멈춘 것은 원래 이름의 자리에서 함께 찾는다. */
export function expand(root, at, links = new Set()) {
  let found = [root];
  const steps = at.split('/');
  for (const [i, step] of steps.entries()) {
    const last = i === steps.length - 1, match = new RegExp('^' + step.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    const fits = name => name === step || step.includes('*') && !name.startsWith('.') && match.test(name) || last && name.startsWith(doomed) && match.test(name.slice(doomed.length).replace(/^\d+\./, ''));
    found = found.flatMap(folder => names(folder).filter(fits).map(name => join(folder, name))).filter(path => {
      const state = look(path);
      if (state?.isSymbolicLink()) links.add(path);
      return state && !state.isSymbolicLink() && (last || state.isDirectory());
    });
  }
  return found;
}
export const plist = path => JSON.parse(execFileSync('plutil', ['-convert', 'json', '-o', '-', path], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));

/** 빌드 하나의 플랫폼, 정식·치트, 식별자, 대표 파일. 표의 모양이 아니면 `{ other: 까닭 }`. */
const shapes = {
  web(path, { id }) {
    const map = look(join(path, 'game-map')), page = join(path, 'game-map/index.html');
    if (map?.isSymbolicLink()) return { other: '지도가 링크인 폴더' };
    if (!map && !look(join(path, 'game-mode'))) return { other: '웹 빌드의 모양이 아님' };
    return { platform: 'web', id, cheat: !!file(join(path, 'game-map/cheat-wall.js')), main: page, ...readCommit(path) };
  },
  pack: (path, { id }) => file(join(path, 'builds.json')) || look(join(path, 'files')) ? { platform: 'web', id, cheat: true, main: join(path, 'builds.json') } : { other: '묶음의 모양이 아님' },
  app(path) {
    const mac = !!look(join(path, 'Contents')), base = mac ? join(path, 'Contents') : path, web = mac ? join(base, 'Resources/web') : join(path, 'web');
    let info;
    try { info = plist(join(base, 'Info.plist')); } catch { return { other: 'Info.plist가 없는 앱' }; }
    const id = ownId(String(info.CFBundleIdentifier ?? '')), platform = mac ? 'mac' : info.CFBundleSupportedPlatforms?.includes('iPhoneSimulator') ? 'simulator' : 'iphone';
    if (!id) return { other: '이 저장소의 앱이 아님' };
    const cheat = look(join(web, 'game-map')) ? !!file(join(web, 'game-map/cheat-wall.js')) : /\.(?:validation|cheat)$/.test(id);
    return { platform, id, cheat, main: join(mac ? join(base, 'MacOS') : base, String(info.CFBundleExecutable)), ...readCommit(web) };
  },
  setup(path) {
    const id = setupId(basename(path));
    return id ? { platform: 'windows', id, cheat: id.endsWith('.validation'), main: path } : { other: '이 저장소의 설치 파일이 아님' };
  },
  package(path) {
    let id;
    try { id = JSON.parse(readFileSync(join(dirname(path), 'output-metadata.json'), 'utf8')).applicationId; } catch { /* aab 옆에는 이 파일이 없다 */ }
    // 기기에 까는 apk와 스토어에 올리는 aab는 서로를 대신하지 못한다.
    return { platform: 'android', id: (id && ownId(id) || '앱') + ' ' + path.split('.').at(-1), cheat: /cheat|validation/i.test(id + basename(path)), main: path };
  },
};

/** 폴더를 끝까지 보아 가장 늦게 바뀐 시각과 안의 링크를 낸다. 링크는 따라가지 않는다. */
export function walk(path) {
  let newest = 0;
  const links = [], open = [path];
  while (open.length) {
    const at = open.pop(), state = look(at);
    if (!state) continue;
    newest = Math.max(newest, state.mtimeMs, state.ctimeMs);
    if (state.isSymbolicLink()) links.push({ from: at, to: resolve(dirname(at), readlinkSync(at)) });
    else if (state.isDirectory()) for (const name of names(at)) open.push(join(at, name));
  }
  return { newest, links };
}

function read(path, tree, place) {
  const state = look(path), common = { path, real: realpathSync(path), tree, place, dev: state.dev, ino: state.ino };
  if (basename(path).startsWith(doomed)) return { ...common, rest: true, kind: '지우다 멈춘 것', at: state.mtimeMs, broken: true, ...walk(path) };
  if (['web', 'pack', 'app'].includes(place.shape) !== state.isDirectory()) return { ...common, other: '폴더와 파일이 뒤바뀜' };
  const found = shapes[place.shape](path, place);
  if (found.other) return { ...common, ...found };
  const main = file(found.main), edition = found.cheat ? '치트' : '정식';
  return { ...common, ...found, edition, copy: place.copy === true, broken: !main, at: main?.mtimeMs ?? 0, kind: `${platforms[found.platform]} ${edition} ${found.id}`,
    // 사람이 둔 파일이 섞인 웹 폴더는 빌드가 만든 이름만 지운다.
    extra: made[place.shape] ? names(path).filter(name => !made[place.shape].test(name) && !name.startsWith(doomed)) : [], ...walk(path) };
}

/** `trees` 는 작업 사본의 절대 경로, `home` 은 사용자 폴더다. 빌드가 아닌 것은 notes 에 까닭과 함께 넣는다. */
export function find({ trees, home }) {
  const builds = [], notes = [], links = new Set(), roots = trees.map(tree => realpathSync(tree));
  const add = (path, tree, place) => {
    const build = read(path, tree, place);
    if (build.other) notes.push({ path, why: build.other + '. 건드리지 않음' }); else builds.push(build);
  };
  for (const tree of roots) for (const place of places) for (const path of expand(tree, place.at, links)) {
    if (place.shape === 'web' && !look(path).isDirectory()) continue; // dist 옆의 기록과 잠금 파일
    add(path, tree, place);
  }
  for (const folder of home ? expand(realpathSync(home), derived.folder + '/*', links) : []) {
    let from;
    try { from = realpathSync(plist(join(folder, 'info.plist')).WorkspacePath); } catch { continue; }
    const tree = roots.filter(root => inside(from, root)).sort((a, b) => b.length - a.length)[0];
    if (tree) for (const path of expand(folder, derived.at, links)) add(path, undefined, derived);
  }
  for (const path of links) if (!look(resolve(dirname(path), readlinkSync(path)))) notes.push({ path, why: '가리키던 것이 없어진 링크. 건드리지 않음' });
  return { builds, notes };
}
