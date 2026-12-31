import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { differences, walk } from '../../tauri/scripts/files.mjs';
import { standaloneBundle } from '../../verification/standalone-bundle.mjs';
import { edition, variantMarker } from './editions.mjs';
import { direct, options, root, run } from './local.mjs';
import { built, kinds } from './xcode.mjs';

/** 앱의 Info.plist 에서 정한 것과 다른 값. */
export function strange(info, { id, name }, version) {
  const landscape = ['UIInterfaceOrientationLandscapeLeft', 'UIInterfaceOrientationLandscapeRight'], scenes = info.UIApplicationSceneManifest;
  const wanted = { CFBundleIdentifier: id, CFBundleDisplayName: name, CFBundleShortVersionString: version, CFBundleVersion: version, MinimumOSVersion: '17.0', UIDeviceFamily: [1, 2], UIStatusBarHidden: true, UIRequiresFullScreen: true };
  const wrong = Object.entries(wanted).filter(([key, value]) => JSON.stringify(info[key]) !== JSON.stringify(value)).map(([key, value]) => `${key} 가 ${JSON.stringify(info[key])} 입니다. ${JSON.stringify(value)} 여야 합니다.`);
  for (const key of ['UISupportedInterfaceOrientations', 'UISupportedInterfaceOrientations~ipad']) if (JSON.stringify([...info[key] ?? []].sort()) !== JSON.stringify(landscape)) wrong.push(`${key} 는 가로 두 방향이어야 합니다.`);
  if (scenes?.UIApplicationSupportsMultipleScenes !== false || scenes.UISceneConfigurations?.UIWindowSceneSessionRoleApplication?.[0]?.UISceneDelegateClassName !== 'TaoSceneDelegate') wrong.push('장면의 설정이 없습니다. iOS 27 에서 켜지지 않습니다.');
  return wrong;
}

export const readInfo = path => JSON.parse(run('plutil', ['-convert', 'json', '-o', '-', join(path, 'Info.plist')]));
export const stagedManifestPath = ({ work }) => join(work, 'staged-manifest.json');

export function nativeIssues(bytes, classNames, { validation = false, marker } = {}) {
  const wrong = ['LQTrackpad', 'LQKeyboard'].filter(name => !classNames.has(name)).map(name => `실행 파일에 ${name} 클래스가 없습니다.`);
  if (bytes.includes('LQ_VALIDATION_MARKER') !== validation) {
    wrong.push(validation ? '실행 파일에 시험판 표식이 없습니다.' : '실행 파일에 시험판 표식이 있습니다.');
  }
  if (marker) {
    if (!bytes.includes(`\0${marker}\0`)) wrong.push(`실행 파일에 제품 표식 ${marker}가 없습니다.`);
    for (const route of ['/__app/tell', '/__app/hide']) {
      if (bytes.includes(route)) wrong.push(`실행 파일에 시험판 처리기 ${route}가 있습니다.`);
    }
  }
  return wrong;
}

export function executableIssues(path, options) {
  // The Rust class lookups also embed these names. Read the Objective-C metadata.
  const names = run('otool', ['-v', '-s', '__TEXT', '__objc_classname', path]);
  const classes = new Set([...names.matchAll(/^\s*[\da-f]+\s+(\w+)\s*$/gim)].map(([, name]) => name));
  return nativeIssues(readFileSync(path), classes, options);
}

const commonAssets = ['source.json', 'game-map/home.html', 'game-map/entry/seoul.webp', 'game-map/tiles/index.json', 'game-map/cities/seoul/tiles/index.json'];
const modeAssets = {
  explore: ['game-map/explore.html', 'seoul-events/map.json', 'seoul-events/reader-directory.json', 'seoul-events/reader-index.json'],
  battle: ['game-map/battle.html', 'game-map/battle-prefetch.json'],
};

export function verifyWeb(staged, delivered, mode, manifestPath) {
  const exact = { exact: true };
  const files = new Map(walk(staged, '', exact));
  const paths = new Set(walk(delivered, '', exact).map(([name]) => name));
  standaloneBundle(mode, paths);
  const missing = [...commonAssets, ...modeAssets[mode]].filter(name => !paths.has(name));
  if (mode === 'battle' && ![...paths].some(name => /^game-mode\/audio\/ost\/.+\.(?:m4a|ogg|mp3|wav)$/iu.test(name))) {
    missing.push('game-mode/audio/ost/ (음원)');
  }
  if (missing.length) throw new Error('앱에 필수 웹 파일이 없습니다.\n' + missing.join('\n'));
  const result = differences(files, new Map(), delivered, exact);
  if (result.wrong.length) throw new Error('앱과 준비한 웹 파일이 다릅니다.\n' + result.wrong.slice(0, 20).join('\n'));
  if (manifestPath) {
    if (!existsSync(manifestPath)) throw new Error(`준비 단계의 해시 기록이 없습니다. ${manifestPath}`);
    const saved = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (JSON.stringify(saved?.files) !== JSON.stringify(result.hashes)) {
      throw new Error(`웹 파일 목록 또는 SHA-256이 준비 단계의 기록과 다릅니다. ${manifestPath}`);
    }
  }
  run(process.execPath, [join(root, 'verification/cheat/cheat-free.mjs'), delivered, `--mode=${mode}`], { stdio: 'inherit' });
  return result;
}

export function verifyVariant(path, selected, kind) {
  const { version } = JSON.parse(readFileSync(join(selected.staged, 'source.json'), 'utf8'));
  if (typeof version !== 'string' || !version) throw new Error('준비한 웹 파일에 판 번호가 없습니다.');
  const info = readInfo(path), wrong = strange(info, selected, version);
  if (info.CFBundleExecutable !== selected.target) wrong.push(`CFBundleExecutable은 ${selected.target}이어야 합니다.`);
  if (info.UIApplicationSupportsIndirectInputEvents !== true) wrong.push('간접 입력 설정이 없습니다.');
  if (info.ITSAppUsesNonExemptEncryption !== false) wrong.push('ITSAppUsesNonExemptEncryption은 false여야 합니다.');
  if (!existsSync(join(path, 'PrivacyInfo.xcprivacy'))) wrong.push('PrivacyInfo.xcprivacy가 없습니다.');
  const platforms = [kinds[kind].simulator ? 'iPhoneSimulator' : 'iPhoneOS'];
  if (JSON.stringify(info.CFBundleSupportedPlatforms) !== JSON.stringify(platforms)) wrong.push(`CFBundleSupportedPlatforms는 ${platforms[0]}이어야 합니다.`);
  if (wrong.length) throw new Error('앱 설정이 다릅니다.\n' + wrong.join('\n'));
  const native = executableIssues(join(path, selected.target), { marker: variantMarker(selected) });
  if (native.length) throw new Error(native.join('\n'));
  const result = verifyWeb(selected.staged, join(path, 'assets/web'), selected.mode, stagedManifestPath(selected));
  if (kinds[kind].signed) run('codesign', ['--verify', '--deep', '--strict', path]);
  console.log(`웹 파일 ${result.count}개, SHA-256 ${result.digest}`);
  return result;
}

if (direct(import.meta)) {
  try {
    const { all, plain } = options(process.argv.slice(2)), { product, channel, for: kind } = all;
    if (plain.length || !Object.hasOwn(kinds, kind) || Object.keys(all).length !== 3) {
      throw new Error('사용법 node ios/scripts/verify-variant.mjs --product=atlas|breach --channel=dev|prod --for=simulator|unsigned|device|mac|archive');
    }
    const selected = edition(product, channel);
    verifyVariant(built(kind, selected), selected, kind);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
