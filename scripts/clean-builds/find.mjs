// 정본: [빌드 정리](../../INFRASTRUCTURE-MIGRATION-CANON.md#빌드-정리)
// 표의 자리에서 빌드를 찾아 종류와 만든 시각을 읽는다. 심볼릭 링크는 따라가지 않는다. 아무것도 쓰지 않는다.
import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { readCommit } from '../../game-map/tools/build-commit.mjs';
import { cheatPrograms, derived, made, ownId, places, platforms, setupId } from './places.mjs';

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

const cheat = '치트', trial = '테스트', formal = '정식', wall = 'game-map/cheat-wall.js';
/** 폴더 하나 안의 이름인지. 경로가 섞인 값은 빌드 밖을 가리킬 수 있어 쓰지 않는다. */
const simple = name => typeof name === 'string' && /^[^/\\\0]+$/.test(name) && name !== '.' && name !== '..';
/** `path` 아래에서 `to` 까지 가는 길에 링크가 있는지. */
function linked(path, to) {
  for (let at = to; at !== path && inside(at, path); at = dirname(at)) if (look(at)?.isSymbolicLink()) return true;
  return false;
}
/** 묶음에 담긴 판마다 주소와 파일을 잇는 표. 하나라도 읽지 못하면 undefined. */
function lists(folder) {
  const read = path => { if (linked(folder, path)) throw new Error('링크'); return JSON.parse(readFileSync(path, 'utf8')); };
  try {
    const builds = read(join(folder, 'builds.json'));
    if (!Array.isArray(builds) || !builds.every(simple)) return;
    const all = builds.map(name => read(join(folder, 'builds', name + '.json')));
    return all.every(list => list && typeof list === 'object') ? all : undefined;
  } catch { return undefined; }
}
/** 표마다 첫 화면이 있고, 표에 적힌 파일이 모두 묶음의 files 안에 진짜 파일로 있는지. */
function whole(folder, all) {
  const files = join(folder, 'files');
  if (linked(folder, files)) return false;
  let kept;
  try { kept = new Set(readdirSync(files, { withFileTypes: true }).filter(each => each.isFile()).map(each => each.name)); } catch { return false; }
  return all.every(list => Object.hasOwn(list, '/game-map/index.html') && Object.values(list).every(name => kept.has(name)));
}
const walled = all => all.some(list => Object.hasOwn(list, '/' + wall));
const standaloneEntry = (web, entry) => file(join(web, 'game-map', entry))?.size &&
  // 첫 화면 home.html 은 독립 앱에도 들어 있다.
  ['index.html', entry === 'explore.html' ? 'battle.html' : 'explore.html']
    .every(name => !look(join(web, 'game-map', name)));
/** 아이폰·아이패드 앱이 어디에서 켜지는지. 기기용인지 시뮬레이터용인지 적혀 있지 않거나 둘 다이면 undefined. 기기용은 서명(`seal`)이 있는지로 가르고, 맥에서 켤 것은 앱 안에 표시가 없어 굽는 대본(ios/scripts/xcode.mjs)이 정한 폴더 이름으로 안다. */
function phone({ CFBundleSupportedPlatforms: listed, DTPlatformName: name }, path, seal) {
  const said = (Array.isArray(listed) && listed.length ? listed : [name]).map(each => String(each).toLowerCase());
  if (said.length !== 1 || said[0] !== 'iphoneos') return said.length === 1 && said[0] === 'iphonesimulator' ? 'simulator' : undefined;
  return !file(seal)?.size ? 'unsigned' : path.split(sep).includes('derived-mac') ? 'ipadOnMac' : 'iphone';
}

/** 빌드 하나의 플랫폼, 치트·테스트·정식, 식별자, 대표 파일. 표의 모양이 아니면 `{ other: 까닭 }`. */
const shapes = {
  web(path, place) {
    const map = join(path, 'game-map'), page = join(map, place.entry ?? 'index.html'), assets = join(map, 'assets'), marked = !!file(join(path, wall));
    if (look(map)?.isSymbolicLink()) return { other: '지도가 링크인 폴더' };
    if (linked(path, join(path, 'source-reader/reader.css'))) return { other: '원문 안내가 링크인 폴더' };
    if (!look(map) && !look(join(path, 'game-mode'))) return { other: '웹 빌드의 모양이 아님' };
    if (place.cheat && !marked) return { other: '치트 빌드의 자리인데 치트 표식이 없음' };
    if (place.entry && (marked || !standaloneEntry(path, place.entry))) return { other: '독립 앱의 진입 문서가 맞지 않음' };
    // index.html 하나만 따로 생긴 폴더가 최신이 되면 온전한 빌드가 지워진다.
    if (file(page)?.size && !names(assets).some(name => name.endsWith('.js') && file(join(assets, name))?.size)) return { other: '스크립트가 없는 웹 폴더' };
    return { platform: 'web', id: place.id, edition: marked ? cheat : formal, main: page, ...readCommit(path) };
  },
  pack(path, { id }) {
    const main = join(path, 'builds.json'), files = join(path, 'files');
    if (!look(main) && !look(files)) return { other: '묶음의 모양이 아님' };
    if (linked(path, files)) return { other: '파일 폴더가 링크인 묶음' };
    // builds.json 은 파일과 판의 표를 다 쓴 뒤에 쓴다. 없거나 비어 있으면 묶다가 멈춘 것이다.
    if (!look(main) || file(main)?.size === 0) return { platform: 'web', id, edition: cheat, main };
    const all = lists(path);
    if (!all) return { other: '판의 표를 읽지 못한 묶음' };
    if (all.length && !whole(path, all)) return { other: '표에 적힌 파일이 없는 묶음' };
    // 판이 하나도 없는 묶음은 따로 세어 온전한 묶음을 밀어내지 못하게 한다.
    return { platform: 'web', id: all.length ? id : id + '(빈 것)', edition: walled(all) ? cheat : trial, main };
  },
  app(path, place) {
    const mac = !!look(join(path, 'Contents')), base = mac ? join(path, 'Contents') : path, card = join(base, 'Info.plist'), seal = join(base, '_CodeSignature/CodeResources');
    if (linked(path, card) || linked(path, seal)) return { other: 'Info.plist나 서명이 링크인 앱' };
    let info;
    try { info = plist(card); } catch { return { other: 'Info.plist가 없는 앱' }; }
    const id = ownId(String(info.CFBundleIdentifier ?? '')), platform = mac ? 'mac' : phone(info, path, seal), program = info.CFBundleExecutable;
    if (!id) return { other: '이 저장소의 앱이 아님' };
    if (!platform) return { other: '기기용인지 시뮬레이터용인지 모르는 앱' };
    if (!simple(program)) return { other: '실행 파일의 이름이 이상한 앱' };
    // 타우리로 구운 아이폰 앱은 assets/web, 그 앞의 앱은 web 에 웹 파일을 담는다.
    const main = join(mac ? join(base, 'MacOS') : base, program), web = (mac ? ['Resources/web'] : ['assets/web', 'web']).map(at => join(base, at)).find(look);
    if (web && linked(path, join(web, 'game-map'))) return { other: '웹 파일이 링크인 앱' };
    if (place.entry && (id !== place.id || !web || !standaloneEntry(web, place.entry))) return { other: '독립 앱의 ID나 진입 문서가 맞지 않음' };
    if (!web && file(main)?.size) return { other: '웹 파일이 없는 앱' };
    const all = web && lists(web) || [];
    // 지도 폴더가 없으면 묶음을 담은 앱이다. 묶음이 끊긴 앱도 최신이 되지 못한다.
    if (web && file(main)?.size && !look(join(web, 'game-map')) && !(all.length && whole(web, all))) return { other: '담긴 묶음이 온전하지 않은 앱' };
    const marked = cheatPrograms.includes(program) || id.endsWith('.cheat') || web && (file(join(web, wall)) || walled(all));
    if (place.cheat && !marked) return { other: '치트 앱의 자리인데 치트 표식이 없음' };
    return { platform, id, edition: marked ? cheat : id.endsWith('.validation') ? trial : formal, main, ...web && readCommit(web) };
  },
  setup(path) {
    const name = basename(path), id = setupId(name);
    return id ? { platform: 'windows', id, edition: / Validation_/.test(name) ? cheat : / Measure_/.test(name) ? trial : formal, main: path } : { other: '이 저장소의 설치 파일이 아님' };
  },
  package(path) {
    const card = join(dirname(path), 'output-metadata.json');
    let info;
    // 파일 이름은 어느 앱이나 app-release 라서 누구의 앱인지 말해 주지 않는다. 그레이들이 옆에 적은 식별자와 파일 이름이 맞을 때만 이 저장소의 빌드로 본다.
    try { info = file(card) && JSON.parse(readFileSync(card, 'utf8')); } catch { /* 아래에서 넘긴다 */ }
    if (!info) return { other: '누구의 앱인지 적은 output-metadata.json이 없음' };
    const id = ownId(String(info.applicationId ?? ''));
    if (!id) return { other: '이 저장소의 앱이 아님' };
    if (!Array.isArray(info.elements) || !info.elements.some(each => each?.outputFile === basename(path))) return { other: 'output-metadata.json에 적히지 않은 파일' };
    const said = [id, basename(dirname(path)), basename(path)].join(' ');
    // 기기에 까는 apk와 스토어에 올리는 aab는 서로를 대신하지 못한다.
    return { platform: 'android', id: id + ' ' + path.split('.').at(-1), edition: /cheat/i.test(said) ? cheat : /validation|measure|debug/i.test(said) ? trial : formal, main: path };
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
  if (linked(path, found.main)) return { ...common, other: '실행 파일이나 index.html이 링크임' };
  // 빈 파일만 있는 빌드는 굽다가 멈춘 것이라 최신이 되지 못한다.
  const main = file(found.main);
  return { ...common, ...found, copy: place.copy === true, broken: !main?.size, at: main?.mtimeMs ?? 0, kind: `${platforms[found.platform]} ${found.edition} ${found.id}`,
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
