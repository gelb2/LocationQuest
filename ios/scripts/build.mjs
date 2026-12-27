// 정본: [플랫폼 폴더](../../AGENTS.md#플랫폼-폴더) · [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 웹 파일과 러스트 라이브러리를 앱으로 묶는다. 시험판의 웹 파일은 pack.mjs 가 먼저 넣고, 정식 앱의 것은 여기서 만든다. 모두 .local-data/ios 에만 생긴다.
// node ios/scripts/build.mjs [--for=device | mac | simulator | unsigned] [--app [--built]]
//   --app   시험판 대신 정식 앱을 굽는다. --built 는 웹 빌드를 다시 하지 않고 있는 것을 쓴다.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { differences } from '../../tauri/scripts/files.mjs';
import { stage, step, version as versionNow } from '../../tauri/scripts/stage.mjs';
import { app, direct, local, options, root, run, trial, web } from './local.mjs';
import { library } from './rust.mjs';
import { buildIn, products, project } from './xcode.mjs';

/** device 는 이어 둔 아이폰과 아이패드에 깔 것, mac 은 맥에서 iPad 앱으로 켤 것이다. 둘은 서명이 들어 Xcode 앱으로 굽는다. unsigned 는 서명 없이 기기용으로 구워지는지만 본다. */
export const kinds = {
  device: { signed: true },
  mac: { signed: true },
  simulator: { destination: 'generic/platform=iOS Simulator', simulator: true },
  unsigned: { destination: 'generic/platform=iOS' },
};
const folder = (kind, edition) => kinds[kind].signed ? products(edition) : join(edition.work, 'derived-' + kind);

/** 그 자리에 구워 둔 앱. */
function apps(kind, edition) {
  const found = [], name = edition.target + '.app';
  const look = (at, depth) => { if (depth && existsSync(at)) for (const each of readdirSync(at)) { const path = join(at, each); if (each === name) found.push(path); else if (statSync(path).isDirectory() && !/\.(?:build|noindex|app)$/.test(each)) look(path, depth - 1); } };
  look(folder(kind, edition), 6);
  return found;
}
/** 구운 앱의 자리. device 와 mac 은 같은 자리에 구우므로 기기에 깔기 전에는 device 로 다시 굽는다. */
export function built(kind, edition = trial) {
  const { signed } = kinds[kind], ready = apps(kind, edition).filter(path => existsSync(join(path, signed ? '_CodeSignature' : 'Info.plist')));
  if (!ready.length) throw new Error(`${kind} 앱이 없습니다. 먼저 build.mjs --for=${kind}${edition === app ? ' --app' : ''} 를 실행하세요.`);
  return ready.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

/** 앱의 Info.plist 에서 정한 것과 다른 값. */
export function strange(info, { id, name }, version) {
  const landscape = ['UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'], scenes = info.UIApplicationSceneManifest;
  const wanted = { CFBundleIdentifier: id, CFBundleDisplayName: name, CFBundleShortVersionString: version, CFBundleVersion: version, MinimumOSVersion: '17.0', UIDeviceFamily: [1, 2], UIStatusBarHidden: true, UIRequiresFullScreen: true };
  const wrong = Object.entries(wanted).filter(([key, value]) => JSON.stringify(info[key]) !== JSON.stringify(value)).map(([key, value]) => `${key} 가 ${JSON.stringify(info[key])} 입니다. ${JSON.stringify(value)} 여야 합니다.`);
  for (const key of ['UISupportedInterfaceOrientations', 'UISupportedInterfaceOrientations~ipad']) if (JSON.stringify([...info[key] ?? []].sort()) !== JSON.stringify(landscape)) wrong.push(`${key} 는 가로 두 방향이어야 합니다.`);
  if (scenes?.UIApplicationSupportsMultipleScenes !== false || scenes.UISceneConfigurations?.UIWindowSceneSessionRoleApplication?.[0]?.UISceneDelegateClassName !== 'TaoSceneDelegate') wrong.push('장면의 설정이 없습니다. iOS 27 에서 켜지지 않습니다.');
  return wrong;
}
function inspect(path, kind, edition, version, staged) {
  const wrong = strange(JSON.parse(run('plutil', ['-convert', 'json', '-o', '-', join(path, 'Info.plist')])), edition, version), delivered = join(path, 'assets/web');
  // start.js 는 시험판의 실행 파일에만 글로 들어 있다.
  if (readFileSync(join(path, edition.target)).includes('/__app/') !== (edition === trial)) wrong.push(edition === trial ? '시험판에 재는 기능이 없습니다.' : '정식 앱에 시험판의 코드가 있습니다.');
  if (staged) wrong.push(...differences(staged.files, staged.texts, delivered).wrong.slice(0, 20));
  else if (!existsSync(join(delivered, 'builds.json'))) wrong.push('웹 파일이 없습니다.');
  if (wrong.length) throw new Error('앱이 정한 것과 다릅니다.\n' + wrong.join('\n'));
  if (staged) step('앱 안 치트 검사', process.execPath, ['verification/cheat/cheat-free.mjs', delivered]);
  if (kinds[kind].signed) step('서명 확인', 'codesign', ['--verify', '--deep', '--strict', path]);
}

function build(kind, edition, ready) {
  const { signed, destination, simulator } = kinds[kind], { work, target, id, name } = edition, source = versionNow(), { version } = source;
  const staged = edition === app ? stage({ web: web(app), source, built: ready }) : undefined;
  if (!staged && !existsSync(join(web(trial), 'builds.json'))) throw new Error('묶음이 없습니다. 먼저 pack.mjs 를 실행하세요.');
  library(edition, { simulator, validation: edition === trial, version });

  writeFileSync(join(work, 'local.xcconfig'), signed ? `DEVELOPMENT_TEAM = ${local().team}\n` : '');
  run('xcodegen', ['generate', '--quiet', '--spec', join(root, 'ios/native/project.yml'), '--project', work, '--project-root', work], { env: { ...process.env, LQ_IOS: join(root, 'ios'), LQ_TARGET: target, LQ_APP_ID: id, LQ_APP_NAME: name, LQ_VERSION: version } });
  // Xcode 는 라이브러리나 웹 파일만 바뀐 것을 알아채지 못한다. 앞서 구운 앱을 지워 처음부터 묶게 한다.
  for (const old of apps(kind, edition)) rmSync(old, { recursive: true });
  if (signed) { if (!buildIn(kind, edition)) { process.exitCode = 1; return; } }
  else {
    const log = join(work, `build-${kind}.log`), { status, stdout, stderr } = spawnSync('xcodebuild', ['-project', project(edition), '-scheme', target, '-configuration', 'Release', '-destination', destination, '-derivedDataPath', folder(kind, edition), 'CODE_SIGNING_ALLOWED=NO', 'build'], { encoding: 'utf8', maxBuffer: 1 << 28 });
    writeFileSync(log, stdout + stderr);
    console.log(stdout.split('\n').filter(line => /error[: ]|\*\* BUILD|Undefined symbol/.test(line)).slice(-12).join('\n'));
    if (status) { console.error('빌드 실패. 기록 ' + log); process.exitCode = 1; return; }
  }
  const path = built(kind, edition);
  inspect(path, kind, edition, version, staged);
  console.log(`${path}\n판 ${version}, 커밋 ${source.commit.slice(0, 9)}`);
}
if (direct(import.meta)) {
  const { value, all } = options(process.argv.slice(2)), kind = value('for', 'device'), unknown = Object.keys(all).filter(name => !['for', 'app', 'built'].includes(name));
  if (!kinds[kind] || unknown.length || (all.built && !all.app)) { console.error(`쓸 수 있는 것: --for=${Object.keys(kinds).join('|')} [--app [--built]]`); process.exit(2); }
  build(kind, all.app ? app : trial, Boolean(all.built));
}
