// 정본: [플랫폼 폴더](../../AGENTS.md#플랫폼-폴더) · [치트 검증판](../../design/BATTLE-CANON.md#치트-검증판)
// 웹 파일과 러스트 라이브러리를 앱으로 묶는다. 시험판의 웹 파일은 pack.mjs 가 먼저 넣고, 정식 앱의 것은 여기서 만든다. 모두 .local-data/ios 에만 생긴다.
// node ios/scripts/build.mjs [--for=device | mac | archive | simulator | unsigned] [--register] [--app [--built]]
//   --register device 와 mac 에만 쓴다. 이어 둔 기기나 이 맥을 개발자 계정에 등록한다. 기기마다 처음 한 번만 붙인다.
//   --app      시험판 대신 정식 앱을 굽는다. archive 는 정식 앱에만 쓴다. --built 는 웹 빌드를 다시 하지 않고 있는 것을 쓴다.
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { differences } from '../../tauri/scripts/files.mjs';
import { stage, step, version as versionNow } from '../../tauri/scripts/stage.mjs';
import { app, direct, local, options, root, run, trial, web } from './local.mjs';
import { library } from './rust.mjs';
import { archived, bundle, derived, kinds } from './xcode.mjs';

const place = (kind, edition) => join(...kind === 'archive' ? [archived(edition), 'Products/Applications'] : [derived(kind, edition), 'Build/Products', kinds[kind].simulator ? 'Release-iphonesimulator' : 'Release-iphoneos'], edition.target + '.app');
/** 구워 둔 앱의 자리. */
export function built(kind, edition = trial) {
  const path = place(kind, edition);
  if (!existsSync(join(path, kinds[kind].signed ? '_CodeSignature' : 'Info.plist'))) throw new Error(`${kind} 앱이 없습니다. 먼저 build.mjs --for=${kind}${edition === app ? ' --app' : ''} 를 실행하세요.`);
  return path;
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

async function build(kind, edition, { ready, register }) {
  const { signed, simulator } = kinds[kind], { work, target, id, name } = edition, source = versionNow(), { version } = source;
  const staged = edition === app ? stage({ web: web(app), source, built: ready }) : undefined;
  if (!staged && !existsSync(join(web(trial), 'builds.json'))) throw new Error('묶음이 없습니다. 먼저 pack.mjs 를 실행하세요.');
  library(edition, { simulator, validation: edition === trial, version });

  writeFileSync(join(work, 'local.xcconfig'), signed ? `DEVELOPMENT_TEAM = ${local().team}\n` : '');
  run('xcodegen', ['generate', '--quiet', '--spec', join(root, 'ios/native/project.yml'), '--project', work, '--project-root', work], { env: { ...process.env, LQ_IOS: join(root, 'ios'), LQ_TARGET: target, LQ_APP_ID: id, LQ_APP_NAME: name, LQ_VERSION: version } });
  // Xcode 는 라이브러리나 웹 파일만 바뀐 것을 알아채지 못한다. 앞서 구운 것을 지워 처음부터 묶게 한다. Xcode 가 굽는 소스는 main.mm, Trackpad.mm, Keyboard.mm, Retry.mm 넷이다.
  for (const old of [derived(kind, edition), ...kind === 'archive' ? [archived(edition)] : []]) rmSync(old, { recursive: true, force: true });
  if (!await bundle(kind, edition, register)) { process.exitCode = 1; return; }
  // 묶음을 만들며 쓴 자리에는 앱이 한 벌 더 남는다.
  if (kind === 'archive') rmSync(derived(kind, edition), { recursive: true, force: true });
  const path = built(kind, edition);
  inspect(path, kind, edition, version, staged);
  console.log(`${kind === 'archive' ? archived(edition) : path}\n판 ${version}, 커밋 ${source.commit.slice(0, 9)}`);
}
if (direct(import.meta)) {
  const { value, all } = options(process.argv.slice(2)), kind = value('for', 'device'), unknown = Object.keys(all).filter(name => !['for', 'register', 'app', 'built'].includes(name));
  if (!kinds[kind] || unknown.length || (all.built && !all.app) || (all.register && !['device', 'mac'].includes(kind)) || (kind === 'archive' && !all.app)) { console.error(`쓸 수 있는 것: --for=${Object.keys(kinds).join('|')} [--register] [--app [--built]]. --register 는 device 와 mac 에, archive 는 --app 과 함께 씁니다.`); process.exit(2); }
  await build(kind, all.app ? app : trial, { ready: Boolean(all.built), register: Boolean(all.register) });
}
